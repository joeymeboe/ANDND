"""Private drafts, immutable checkpoints and explicit handoff transitions."""
import json
import secrets
from .architecture import guard
from time import time

from .queue import Queue, identity, includes, public
from .store import digest, local, require

TTL = 2 * 60 * 60


def selected(manifest, scope):
    return {p: token for p,token in manifest.items() if includes(p,scope)}


def changed(base, files):
    return sorted(p for p in base.keys() | files.keys() if base.get(p) != files.get(p))


def stamp(check, doc):
    return digest([selected(doc['files'],check['paths']),doc['version'],
                   {k:doc['dependencies'].get(k) for k in check['needs']},
                   check['command'],check['version'],check['environment']])


def assess(doc, environment=None):
    for row in doc['checks']:
        row['valid'] = (row['passed'] and row['fingerprint']==stamp(row,doc)
                        and (not environment or environment == row['environment'])
                        and not row.get('invalidated'))
        if not row['valid']:
            row['invalidated']=True


def evidence(raw,doc,scope):
    row = json.loads(raw)
    fields = {'name','command','version','environment','expected','observed','paths','passed'}
    require(isinstance(row,dict) and fields <= row.keys() <= fields | {'needs','evidence'},
            'Provide complete check metadata')
    for name in fields-{'paths','passed'}:
        require(isinstance(row[name],str) and row[name].strip(), "Missing check " + name)
    require(isinstance(row['passed'],bool), "Check outcome must be boolean")
    require(isinstance(row['paths'],list) and row['paths'] and
            all(isinstance(x,str) and includes(x,scope) and (x in doc['files'] or x in doc['base'])
                for x in row['paths']), "Record exact staged evidence inputs")
    row.setdefault('needs', sorted(doc['dependencies']))
    require(isinstance(row['needs'],list) and set(row['needs']) <= doc['dependencies'].keys(),
            'Unknown proof dependency')
    row['fingerprint'] = stamp(row,doc)
    return row


class Work(Queue):
    def working(self, t):
        return self.storage / "attempts" / t['lease']['attempt']

    def check_hold(self,t):
        reason = self.held(t)
        require(not reason, reason)

    def current(self,a,*,allow_stale=False):
        t = next((x for x in self.tasks.values() if x.get('lease',{}).get('token')==a.claim), None)
        require(t and t['state']=='claimed', 'Stale or unknown claim')
        lease = t['lease']
        require(lease['actor']==self.actor and self.permitted(t), "Wrong writer")
        require(lease['until']>time(), 'Claim expired. Inspect recovery')
        require(a.head==t['head'], "Checkpoint changed. Read resume first")
        if not allow_stale:
            self.check_hold(t)
            reason = self.gate(t)
            require(not reason,reason)
        return t

    def brief(self,t,doc):
        stale=[r['name'] for r in doc['checks'] if not r['valid']]
        valid=[r['name'] for r in doc['checks'] if r['valid']]
        summary=[t['key']+' · '+t['spec']['title'],t['next']]
        if valid:
            summary.append('Reuse '+', '.join(valid))
        if stale:
            summary.append('Review '+', '.join(stale))
        if t.get('reason'):
            summary.append(t['reason'])
        return dict(summary='\n'.join(summary),
                    key=t['key'],head=t['head'],next=t['next'],title=t['spec']['title'],
                    source=t['spec'].get('source'),version=doc['version'],
                    needs=doc['dependencies'],changes=changed(doc['base'],doc['files']),
                    checks=doc['checks'],done=doc['done'],notes=doc['notes'],
                    stale_checks=stale,
                    blocker=t.get('reason'),condition=t.get('condition'),
                    pending=self.pending_effects(t['key']),reviewer=t['reviewer'],
                    refs=t['spec'].get('refs',[]),restrictions=t.get('restrictions',[]),
                    recovered=doc.get('recovered',[]))

    def base(self,t):
        return self.files.capture(t['inputs'] + t['write'])

    def claim(self,t,a):
        reason = self.unavailable(t,explicit=a.cmd=='claim')
        require(not reason, reason)
        guard(self.root,t['write'],t['key'],self.actor)
        offer=t.get('offer')
        if (t.get('dual') and offer) or getattr(a,'ack',None):
            require(offer and getattr(a,'ack',None) == offer['id'] and
                    a.version == offer['version'] and a.head == offer['head'],
                    'Acknowledge the current offer ID, head and source version explicitly')
        if getattr(a,'head',None) is not None:
            require(a.head == t['head'], "Offered checkpoint changed")
        if getattr(a,'version',None):
            require(a.version == t['spec']['version'], 'Source revision changed')
        require(not self.pending_effects(t['key']), 'Unsettled operation requires reconciliation')
        before = self.read(t)
        base = self.base(t)
        doc = dict(files=base,base=base,checks=[],done=[],notes=[])
        if before:
            self.files.verify(before['files'])
            self.files.verify(before['base'])
            doc = before
            expected = doc['files'] if doc.get('published') else doc['base']
            require(selected(expected,t['write'])==selected(base,t['write']),
                    'Shared file changed. Reconcile the staged patch before continuing')
            doc['files'] = selected(doc['files'],t['write']) | selected(base,t['inputs'])
            doc['base'] = base
            doc.pop('published',None)
        doc.update(version=t['spec']['version'],dependencies=self.dependencies(t),next=t['next'])
        assess(doc,getattr(a,'environment',None))
        t['generation'] += 1
        t['lease'] = dict(token=secrets.token_hex(24),actor=self.actor,
                          attempt=secrets.token_hex(16),until=time()+TTL)
        stage = self.working(t)
        self.files.materialize(doc['files'],stage,t['inputs']+t['write'])
        offer = t.pop('offer',None)
        t.pop('recipient',None)
        t['state']='claimed'
        doc = self.snapshot(t,doc)
        self.event('pickup' if offer else 'claim',t,offer=offer,attempt=t['lease']['attempt'])
        return dict(self.access(t,doc),accepted_offer=offer)

    def access(self,t,doc):
        return dict(key=t['key'],head=t['head'],generation=t['generation'],
                    stage=str(self.working(t)),claim=t['lease']['token'],
                    expires=local(t['lease']['until']),brief=self.brief(t,doc))

    def resume(self,t,environment=None):
        require(t['state']=='claimed' and t['lease']['actor']==self.actor and self.permitted(t),
                'Only the current writer may resume')
        self.check_hold(t)
        require(time()<t['lease']['until'], 'Expired. Inspect recovery')
        doc=self.read(t)
        files=self.draft(t,doc)
        require(self.base(t)==doc['base'], "Base changed. Save and offer for reconciliation")
        reason=self.gate(t)
        require(not reason,reason)
        delta=changed(doc['files'],files)
        doc.update(files=files,dependencies=self.dependencies(t))
        assess(doc,environment)
        return dict(self.access(t,doc),uncheckpointed=delta)

    def draft(self,t,doc):
        files = self.files.capture(t['inputs'] + t['write'], self.working(t))
        require(selected(files,t['inputs'])==selected(doc['base'],t['inputs']),
                'Staged read-only input changed')
        return files

    def save_draft(self,t,a):
        doc=self.read(t)
        doc['files']=self.draft(t,doc)
        self.files.verify(doc['base'])
        self.files.verify(doc['files'])
        doc['next']=t['next']=a.next
        doc['done'] += a.done
        doc['notes'] += a.note
        doc['dependencies']=self.dependencies(t)
        checks={r['name']:r for r in doc['checks']}
        for raw in a.check:
            row=evidence(raw,doc,t['write']+t['inputs'])
            checks[row['name']]=row
        doc['checks']=list(checks.values())
        assess(doc)
        t['lease']['until']=time()+TTL
        if a.cmd=='pause':
            doc['blocker']=a.blocked
            doc['condition']=a.condition
        return self.snapshot(t,doc)

    def release(self,t,event,recipient=None):
        lease=t.pop('lease')
        t['offer']=dict(id=self.operation,author=lease['actor'],generation=t['generation'],head=t['head'],
                        version=t['spec']['version'],at=local())
        if recipient:
            t['recipient']=identity(recipient)
        t['state']='offered'
        self.event(event,t,offer=t['offer'],recipient=recipient)

    def checkpoint(self,a):
        t=self.current(a,allow_stale=a.cmd=='pause')
        doc=self.save_draft(t,a)
        if a.cmd=='pause':
            self.release(t,'offer' if a.offer else 'block',a.to)
            if a.blocked:
                require(a.condition,'Provide the exact release condition')
                t.update(state='blocked',reason=a.blocked,condition=a.condition)
                self.event('blocked',t,reason=a.blocked,condition=a.condition)
        else:
            self.event('checkpoint',t)
        return dict(key=t['key'],state=t['state'],head=t['head'],brief=self.brief(t,doc),
                    offer=t.get('offer'))

    def renew(self,a):
        t=self.current(a)
        t['lease']['until']=time()+TTL
        self.event('renew',t)
        return dict(head=t['head'],expires=local(t['lease']['until']))

    def recover(self,t):
        require(t['state']=='claimed' and t['lease']['until']<=time(),
                "A current writer cannot be displaced")
        self.check_hold(t)
        require(self.lead or self.permitted(t), 'Not a permitted recovery agent')
        # A late writer can only change the old stage. Revoke under the same
        # SQLite lock that guards publication. Retain even failed snapshots.
        reason=None
        try:
            doc=self.read(t)
            self.files.verify(doc['base'])
            self.files.verify(doc['files'])
            draft=self.draft(t,doc)
            doc['recovered']=changed(doc['files'],draft)
            doc['files']=draft
            if doc['recovered']:
                doc['notes'].append("Examine unverified edits recovered from the prior stage")
            assess(doc)
            self.snapshot(t,doc)
            if self.pending_effects(t['key']):
                reason='Operation outcome unknown'
        except ValueError as error:
            reason=str(error)
            # Identify the most recent provably intact baseline without
            # promoting or discarding unverified bytes from the failed run.
            for seq, in self.db.execute(
                    'SELECT seq FROM snapshots WHERE key=? ORDER BY seq DESC',(t['key'],)):
                try:
                    prior=self.read(t,seq)
                    self.files.verify(prior['files'])
                    self.files.verify(prior['base'])
                except ValueError:
                    continue
                t['recovery']={'verified':seq}
                try:
                    current=self.files.capture(t['write']+t['inputs'],self.working(t))
                    t['recovery']['unverified']=changed(prior['files'],current)
                except ValueError:
                    t['recovery']['unsafe']=True
                break
        t['abandoned']=t['lease']['attempt']
        self.release(t,'expired')
        if reason:
            t.update(state='quarantine',reason=reason)
            self.event('quarantine',t,reason=reason,recovery=t.get('recovery'))
        return public(t)

    def take(self,a):
        if a.cmd=='claim':
            return self.claim(self.get(a.key),a)
        problems={}
        for t in self.choices():
            if t['state']=='claimed' and t['lease']['until']<=time() and not self.held(t) and self.permitted(t):
                self.recover(t)
            if self.unavailable(t):
                continue
            # A stale or damaged candidate must not prevent unrelated work.
            self.db.execute('SAVEPOINT candidate')
            try:
                result=self.claim(t,a)
            except ValueError as error:
                self.db.execute('ROLLBACK TO candidate')
                t=self.tasks[t['key']]=json.loads(self.db.execute(
                    'SELECT data FROM units WHERE key=?',(t['key'],)).fetchone()[0])
                problems[t['key']]=str(error)
                t.update(state='quarantine',reason=str(error))
                self.event('quarantine',t,reason=str(error))
            else:
                return result
            finally:
                self.db.execute('RELEASE candidate')
        return dict(key=None,quarantined=problems,reason="No eligible adopted work")

    def reconcile(self,t,a):
        self.admin()
        self.check_hold(t)
        require(t['state'] in ('quarantine','offered','blocked') and a.head==t['head'],
                "Inspect the current checkpoint before recovery")
        require(not self.pending_effects(t['key']), 'Resolve unknown operations first')
        if a.cmd=='reconcile':
            doc=self.read(t,a.snapshot)
            require(doc is not None, "Choose a verified checkpoint")
            self.files.verify(doc['files'])
            current=self.base(t)
            require(digest(current)==a.base, 'Base changed. Inspect again')
            # Files changed externally are retained, never silently overwritten.
            # Keep prior drafts and old checkpoints addressable for manual merge.
            local_changes=changed(doc['base'],doc['files'])
            remote_changes=changed(doc['base'],current)
            merged=current.copy()
            for path in local_changes:
                if path in remote_changes or not includes(path,t['write']):
                    continue
                if path in doc['files']:
                    merged[path]=doc['files'][path]
                else:
                    merged.pop(path,None)
            doc.update(files=merged,base=current,recovered=sorted(set(remote_changes)&set(local_changes)))
            doc.pop('published',None)
            doc['notes'].append('Reconciled checkpoint '+str(a.snapshot)+'. Compare conflicted paths against archived bytes. '+a.reason)
            assess(doc)
            t['next']=a.next
            self.snapshot(t,doc)
        else:
            require(t['state']=='blocked', 'No ordinary blocker to clear')
        for k in ('condition','reason','recovery'):
            t.pop(k,None)
        t['state']='offered'
        t['offer']=dict(id=self.operation,author=self.actor,generation=t['generation'],head=t['head'],
                        version=t['spec']['version'],at=local())
        self.event(a.cmd,t,reason=a.reason)
        return public(t)

