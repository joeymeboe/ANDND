"""Discovery is read-only. Only adopted units with known scopes can be claimed."""
from collections import Counter
import hashlib
import re

from .files import Files
from .store import Store, digest, local, require

RESERVED = {"claimed", "publishing", "quarantine", "review"}
WILDCARD = "*"


def identity(key):
    require(isinstance(key, str) and re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_./-]{0,180}', key)
            and not any(x in ('', '.', '..') for x in key.split('/')), "Invalid work ID")
    return key


def includes(path, scope):
    return any(path == x or x.endswith('/') and path.startswith(x) for x in scope)


def overlap(first, second):
    # Reserve ancestor file names too, even before either path exists.
    return any(a == b or a.startswith(b + '/') or b.startswith(a + '/')
               for x in first for y in second for a in [x.rstrip('/')] for b in [y.rstrip('/')])


def create(spec):
    return dict(key=identity(spec['key']), spec=spec, generation=0, head=0,
                state="inactive", write=[], inputs=[], resources=[], roles=[], adopted=None)


def ordering(t):
    spec = t['spec']
    return (spec.get('priority', 99), spec.get('order', 9999), t['state'] != 'offered', t['key'])


def public(t):
    summary = {k: t[k] for k in ('key','state','generation','head','write','inputs','resources',
        'roles','reviewer','publisher','dual','recipient','restrictions','reason','next',
        'condition','offer','stale','retired','verdict','recovery') if k in t}
    summary['source'] = t['spec']
    if 'lease' in t:
        summary.update(writer=t['lease']['actor'], expires=local(t['lease']['until']))
    return summary


class Queue(Store):
    def __init__(self, db, root, actor):
        super().__init__(db, root, actor)
        self.files = Files(root, self.storage)
        self.source_digests = {}

    @property
    def lead(self):
        return self.actor == self.meta["lead"]

    @property
    def roles(self):
        return self.roles_for(self.actor)

    def roles_for(self,actor):
        extra = {'lead'} if actor == self.meta['lead'] else set()
        return set(self.meta['roles'].get(actor, [])) | {'worker'} | extra

    def admin(self):
        require(self.lead, "Coordinator required")

    def reviewer(self, t):
        role = t.get('reviewer') or t['spec'].get('reviewer', 'lead')
        require(role in self.roles or role == '@' + self.actor,
                "The designated reviewer is required")

    def get(self, key):
        key = self.meta["catalog"].get("aliases", {}).get(key, key)
        require(key in self.tasks, "Unknown work ID")
        return self.tasks[key]

    def set_role(self, a):
        self.admin()
        roles = self.meta["roles"].copy()
        require('lead' not in a.role, 'Reserved coordinator role')
        roles[identity(a.who)] = [identity(x) for x in a.role]
        self.set('roles', roles)
        self.event('roles', who=a.who, roles=a.role)
        return {'agent': a.who, 'roles': a.role}

    def _lineage(self, key):
        todo, seen = [key], set()
        while todo:
            k = todo.pop()
            if not k or k in seen:
                continue
            seen.add(k)
            spec = self.tasks.get(k, {}).get("spec", {})
            todo.extend([spec.get("parent"), *spec.get("links", [])])
        return seen

    def held(self, t):
        for name in sorted(self._lineage(t['key']) | {WILDCARD}):
            if name in self.meta["holds"]:
                return "Held by " + name + ": " + self.meta['holds'][name]['reason']
        return None

    def hold(self, a):
        scope = WILDCARD if a.key == WILDCARD else self.get(a.key)['key']
        holds = self.meta['holds'].copy()
        if a.cmd == "release-hold":
            self.admin()
            require(scope in holds, "No such hold")
            del holds[scope]
        else:
            require(scope not in holds, "Scope already held")
            holds[scope] = dict(by=self.actor, reason=a.reason, at=local())
        self.set("holds", holds)
        self.event(a.cmd, self.tasks.get(scope), scope=scope, reason=a.reason)
        return {'scope':scope, 'held':scope in holds}

    def scope_conflict(self, t):
        k = t['key']
        for x, other in self.tasks.items():
            if x == k or other['state'] not in RESERVED:
                continue
            if (k in self._lineage(x) or x in self._lineage(k)
                or overlap(t['write'],other['write'] + other['inputs'])
                or overlap(other['write'],t['inputs'])
                or set(t['resources']).intersection(other['resources'])):
                return "Overlaps " + x
        return None

    def _hash_source(self, name):
        if name not in self.source_digests:
            path = self.root / name
            self.files.scope([name])
            self.source_digests[name] = hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None
        return self.source_digests[name]

    def check_source(self, t):
        if t.get('retired'):
            return 'Retired or removed. Reconcile its successor mapping'
        if t.get('stale'):
            return 'Source revision changed. Reconcile before adoption'
        if 'source_hash' in t and self._hash_source(t['spec']['source']) != t['source_hash']:
            return 'Source file changed. Run sync'
        if t.get('imported'):
            for ref in t['spec'].get('refs',[]):
                if not (self.root/ref).exists():
                    return 'Missing reference. Run sync'
        return None

    def dependencies(self, t):
        return {dep: [self.tasks[dep]['spec']['version'],self.tasks[dep]['head']]
                for dep in t['spec'].get('needs',[]) if dep in self.tasks}

    def gate(self, t, visiting=(), verified=None):
        k, spec = t['key'], t['spec']
        if verified is None:
            verified=set()
        if k in verified:
            return None
        if k in visiting:
            return 'Dependency cycle through ' + k
        reason = self.held(t) or self.check_source(t)
        if reason:
            return reason
        if spec.get('blocked') or spec.get('status') == 'blocked':
            return spec.get('blocked') or 'Blocked in source'
        for dep in spec.get('needs', []):
            item = self.tasks.get(dep)
            if not item:
                return 'Missing prerequisite ' + dep
            reason = self.gate(item, visiting+(k,),verified)
            if reason:
                return reason
            if not self.accepted(item):
                return 'Waiting for ' + dep
        verified.add(k)
        return None

    def accepted(self, t):
        if t['spec'].get('blocked') or t.get('retired') or t.get('stale'):
            return False
        return (t['spec'].get('status') == 'complete'
                or t['state'] == 'accepted' and not t.get('imported')
                and t.get('accepted_deps') == self.dependencies(t))

    def permitted(self,t,actor=None):
        actor=actor or self.actor
        return bool(set(t['roles']) & (self.roles_for(actor) | {WILDCARD, '@'+actor}))

    def unavailable(self,t,explicit=False):
        if self.accepted(t):
            return 'Complete'
        if t.get('retired'):
            return 'Retired'
        if t['state'] == 'inactive':
            return self.held(t) or t['spec'].get('blocked') or 'Awaiting scope adoption'
        if t['state'] not in ('available','offered'):
            return t.get('reason') or t['state']
        if not self.permitted(t):
            return 'Writing role required'
        if t.get('recipient') and t['recipient'] != self.actor:
            return 'Named recipient only'
        if self.pending_effects(t['key']):
            return 'Unsettled operation requires reconciliation'
        if not explicit and t.get('offer') and t.get('dual'):
            return 'Use claim with explicit acknowledgment'
        return self.gate(t) or self.scope_conflict(t)

    def choices(self):
        return sorted(self.tasks.values(), key=ordering)

    def listing(self, a):
        open_rows, reasons, pending = [], Counter(), []
        for t in self.choices():
            reason = self.unavailable(t)
            if reason:
                reasons[reason] += 1
                if reason=='Awaiting scope adoption' and len(pending)<a.limit:
                    pending.append(t['key'])
            if reason == 'Complete' or (reason and not a.all):
                continue
            if len(open_rows) < a.limit:
                open_rows.append(dict(key=t['key'],title=t['spec']['title'],priority=ordering(t)[0],
                                      state=t['state'],head=t['head'],next=t.get('next'),reason=reason))
        return dict(items=open_rows,eligible=len(self.tasks)-sum(reasons.values()),
                    awaiting_scope=pending,excluded=dict(reasons),holds=self.meta['holds'])

    def adopt(self, a):
        key = identity(a.key)
        if a.cmd == 'add':
            self.admin()
            require(key not in self.tasks and key not in self.meta['catalog'].get('aliases',{}),
                    "Unit already exists")
            parent = self.get(a.parent)['key'] if a.parent else None
            needs = sorted({self.get(dep)['key'] for dep in a.needs})
            spec = dict(key=key,title=a.title,parent=parent,needs=needs,priority=a.priority,
                        order=a.order,status='planned',reviewer=a.reviewer or 'lead')
            spec['version'] = digest(spec)
            t = create(spec)
        else:
            t = self.get(key)
            if not self.lead:
                self.reviewer(t)
            require(t['state'] in ('inactive','available','offered') and not t.get('retired'),
                    "Finish, revoke or recover current work before changing scope")
            spec = t['spec']
            require(spec.get('status') not in ('complete','blocked') and not spec.get('blocked'),
                    "This source has no assignable work")
            require(a.version == spec["version"], "Acknowledge the exact source version from status")
            require(a.reason.strip(), "Record authorization and prior writer disposition")
            if spec.get('source'):
                require(self._hash_source(spec['source']) == t.get('source_hash'), 'Run sync first')
        writes = self.files.scope(a.write)
        reads = self.files.scope(a.input)
        require(writes and not overlap(reads,writes), "Separate inputs from the nonempty edit scope")
        require(not self.held(t), "Resolve applicable user hold first")
        if t['head']:
            require(writes==t['write'] and reads==t['inputs'] and t.get('stale'),
                    "Only reconcile an actual source change. Keep checkpoint scope")
        prescribed = spec.get("roles") or [WILDCARD]
        roles = a.role or prescribed
        require(WILDCARD in prescribed or set(roles) <= set(prescribed),
                "Cannot expand source permissions")
        reviewer = a.reviewer or spec.get('reviewer') or 'lead'
        require(not t.get('imported') or reviewer == spec.get('reviewer','lead'),
                'Keep existing reviewer')
        t.update(write=writes,inputs=reads,roles=roles,reviewer=reviewer,
                 dual=a.dual or t['key'].startswith('spells/'),publisher=a.publisher,
                 restrictions=a.restriction,resources=sorted(set(a.resource)),next=a.next,adopted=spec['version'],
                 state='offered' if t['head'] else 'available')
        for k in ('reason','condition','stale'):
            t.pop(k,None)
        if t['dual'] and a.cmd=='adopt':
            t['offer']=dict(author=self.actor,generation=t['generation'],head=t['head'],at=local())
            t['state']='offered'
        if t.get('offer'):
            t['offer'].update(version=spec['version'],id=self.operation)
        self.event(a.cmd,t,reason=getattr(a,'reason',None),paths=writes,version=spec['version'])
        return public(t)


    def sync(self):
        from .catalog import scan
        self.admin()
        source = scan(self.root)
        units = source.pop('units')
        incoming = set()
        stats = Counter()
        for spec in units:
            key = spec['key']
            require(key not in incoming, "Repeated work ID")
            incoming.add(key)
            t = self.tasks.get(key)
            if t is None:
                t = create(spec)
                t['imported'] = True
                stats['new'] += 1
            else:
                require(t.get("imported"), "Resolve custom unit collision: " + key)
                if spec['version'] != t['spec']['version'] or t.get('retired'):
                    stats['updated'] += 1
                    if t['adopted'] is not None:
                        same = all(spec.get(k)==t['spec'].get(k) for k in
                                   ('requirement','parent','needs','links','reviewer'))
                        if (t['state']=='schedule' and spec['status']=='complete'
                                and not spec.get('blocked') and same and not self.held(t)
                                and not t.get('stale')
                                and digest(self.base(t))==t['verdict']['manifest']):
                            t['state'] = 'accepted'
                            t['next'] = 'Complete'
                            t.pop('stale',None)
                            self.event('schedule-accepted',t,version=spec['version'])
                        else:
                            t['stale'] = True
                    t.pop('retired',None)
                t['spec'] = spec
            t['source_hash'] = self._hash_source(spec['source'])
            self.save(t)
        for key, t in self.tasks.items():
            if t.get('imported') and key not in incoming and not t.get('retired'):
                t['retired'] = source.get('successors',{}).get(key) or ['Review removal']
                self.save(t)
                stats['retired'] += 1
        for alias in source.get('aliases',{}):
            old = self.tasks.get(alias)
            require(not old or old['state']=='inactive' and not old['head'],
                    'Reconcile existing writer before redirecting alias ' + alias)
        # A renamed, merged or split task must not escape an existing stop.
        holds=self.meta['holds'].copy()
        moved={k:[v] for k,v in source.get('aliases',{}).items()}
        for old, targets in (source.get('successors',{}) | moved).items():
            if old in holds:
                for target in targets:
                    holds.setdefault(target,holds[old])
                del holds[old]
        self.set('holds',holds)
        self.set('catalog',source)
        self.event('sync',counts=dict(stats))
        return {'units':len(units),'changes':dict(stats),'issues':source['issues']}

    def report(self):
        return {'workspace': self.root.name, 'items': len(self.tasks),
                'states':dict(Counter(t['state'] for t in self.tasks.values())),
                'issues':self.meta['catalog'].get('issues',[]),
                'holds':self.meta['holds'], 'pending':[
                    dict(key=k,state=t['state'],head=t['head'],next=t.get('next'),
                         reason=t.get('reason'),writer=t.get('lease',{}).get('actor'))
                    for k,t in self.tasks.items() if t['state'] not in ('inactive','accepted')]}

