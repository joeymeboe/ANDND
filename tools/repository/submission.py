"""Bind local integration to the reviewed change. No transfer or review authority.

Run at the authoritative Bazzite checkout. The ledger is opened read-only.
The only checkout this module creates is a new disposable workspace.
"""
from contextlib import closing, contextmanager
from copy import deepcopy
from hashlib import sha256
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from handoffs.files import _DIR, _blob, _directory, _path, _read
from handoffs.publish import Ledger, proven
from handoffs.queue import identity, includes, overlap
from handoffs.store import digest, location, regular, require
from handoffs.work import assess, changed
from repository.check import check_path


def pin(record):
    """Exact payload fingerprint for the designated reviewer. Never a signature."""
    return digest({k: v for k, v in record.items() if k not in ('decision', 'source', 'id')})


def _git_env():
    safe = {k: v for k, v in os.environ.items() if not k.startswith('GIT_')}
    return dict(safe, GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM='1',
                GIT_NO_REPLACE_OBJECTS='1', GIT_OPTIONAL_LOCKS='0', GIT_TERMINAL_PROMPT='0',
                GIT_ALLOW_PROTOCOL='file', GIT_NO_LAZY_FETCH='1')


def _git(root, *args):
    p = subprocess.run(['git', '-c', 'core.hooksPath=/dev/null', *args],
                       cwd=root, env=_git_env(), capture_output=True)
    require(p.returncode == 0, 'Unable to check the pinned Git state')
    return p.stdout


def _oid(value):
    require(isinstance(value, str) and re.fullmatch('[0-9a-f]{40}([0-9a-f]{24})?', value),
            'Expected full Git object ID')
    return value


def _sha(value):
    require(isinstance(value, str) and re.fullmatch('[0-9a-f]{64}', value), 'Missing SHA-256')
    return value


def _public(paths):
    seen = {}
    for p in paths:
        require(_path(p) == p and not p.endswith('/') and not list(check_path(p, seen)),
                'Expected canonical, public, portable file')


def _tree(root, base):
    require(_git(root, 'cat-file', '-t', _oid(base)) == b'commit\n', 'Expected a commit')
    result = {}
    for entry in _git(root, 'ls-tree', '--full-tree', '-rz', base).split(b'\0')[:-1]:
        meta, raw = entry.split(b'\t', 1)
        mode, kind, oid = meta.decode().split()
        result[raw.decode()] = mode, kind, oid
    return result


def _original(root, base, paths):
    tree = _tree(root, base)
    # Read only the requested Git objects, without passing file names to Git.
    with subprocess.Popen(['git', 'cat-file', '--batch'], cwd=root, env=_git_env(),
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL) as git:
        out = {}
        try:
            for p in paths:
                if p not in tree:
                    out[p] = None, None
                    continue
                mode, kind, oid = tree[p]
                require(mode in ('100644', '100755') and kind == 'blob', 'Unexpected base entry')
                git.stdin.write(oid.encode() + b'\n')
                git.stdin.flush()
                fields = git.stdout.readline().split()
                require(len(fields)==3 and fields[:2]==[oid.encode(), b'blob'], 'Missing base object')
                data = git.stdout.read(int(fields[2]))
                require(git.stdout.read(1) == b'\n', 'Truncated base object')
                out[p] = sha256(data).hexdigest(), mode
        finally:
            git.stdin.close()
        require(git.wait() == 0, 'Base object read failed')
        return out


def _hash_mode(item):
    if item is None:
        return None, None
    mode, data = item
    return sha256(data).hexdigest(), '100755' if mode & 0o100 else '100644'


def _live(root, paths):
    fd = os.open(root, _DIR)
    try:
        out = {}
        for p in paths:
            with _directory(fd, Path(p).parent, optional=True) as folder:
                out[p] = _hash_mode(None if folder is None else _read(folder, Path(p).name))
        return out
    finally:
        os.close(fd)


def manifest(root, base, paths, inputs=()):
    """Capture exactly the declared paths. Include both sides of every rename."""
    root = Path(root).resolve(strict=True)
    paths, inputs = list(paths), list(inputs)
    names = paths + inputs
    require(paths and len(set(names)) == len(names), 'Missing paths or duplicate path')
    _public(names)
    src, dst = _original(root, base, names), _live(root, names)
    files = []
    for p in paths:
        require(src[p] != dst[p], 'No reviewed change at a declared output')
        files.append(dict(path=p, before=src[p][0], before_mode=src[p][1],
                          after=dst[p][0], mode=dst[p][1]))
    for p in inputs:
        require(src[p] == dst[p] and src[p][0] is not None, 'Input changed or missing')
    return dict(files=files, inputs={p: src[p][0] for p in inputs})


@contextmanager
def _ledger(root, actor):
    path = location(root) / 'ledger.db'
    for suffix in ('', '-journal', '-shm', '-wal'):
        regular(Path(str(path) + suffix))
    try:
        with closing(sqlite3.connect(path.as_uri()+'?mode=ro', uri=True, timeout=0)) as db:
            db.execute('PRAGMA query_only=ON')
            db.execute('BEGIN')
            yield Ledger(db, root, actor)
    except sqlite3.Error as exc:
        raise ValueError('No current read-only ledger snapshot') from exc


def _request(root, data, source, reviewer):
    required = {'task','revision','owner','outcome','base','files','inputs','checks',
                'dependencies','decision'}
    optional = {'provides','consumes','coupled'}
    if source == 'handoff':
        required.add('receipt')
    require(required <= data.keys() <= required | optional, 'Unexpected submission fields')
    task = identity(data['task'])
    require(identity(reviewer) != identity(data['owner']), 'Independent review required')
    for key in ('revision','outcome'):
        require(isinstance(data[key], str) and data[key].strip(), 'Missing scope or outcome')
    for key in optional:
        ids = data.get(key, [])
        require(isinstance(ids, list) and len(set(ids)) == len(ids), 'Duplicate reservation')
        for name in ids:
            identity(name)
    for k in ('inputs','checks','dependencies'):
        require(isinstance(data[k], dict), 'Expected named evidence pins')
        for name, value in data[k].items():
            require(isinstance(name, str) and name.strip(), 'Missing input name')
            _sha(value)
    for dep in data['dependencies']:
        require(identity(dep) != task, 'Self dependency')
    require(data['checks'] and task not in data.get('coupled', []), 'Missing checks or bad group')
    decision = data['decision']
    require(isinstance(decision, dict) and decision.get('accepted') is True
            and decision == dict(by=reviewer, accepted=True, pin=pin(data)),
            'Missing, changed or unauthorized decision')
    require(isinstance(data['files'], list) and all(isinstance(f, dict) and 'path' in f
            for f in data['files']), 'Expected file manifest')
    observed = manifest(root, data['base'], [f['path'] for f in data['files']], data['inputs'])
    require(observed == {k: data[k] for k in observed}, 'Review no longer matches the change')
    out = dict(deepcopy(data), source=source)
    return dict(out, id=digest(out))


def direct(root, record, *, reviewer):
    """Use only a fresh decision from the direct owner procedure. See submissions.md."""
    root = Path(root).resolve(strict=True)
    result = _request(root, record, 'direct', reviewer)
    if os.path.lexists(root / 'private' / 'work-handoffs'):
        with _ledger(root, reviewer) as q:
            _check_direct(q, record)
    return result


def _check_direct(q, record):
    task = record['task']
    require(task not in q.meta['catalog'].get('aliases', {}), 'Use canonical scope')
    unit = q.tasks.get(task, {'key': task})
    require(not unit.get('adopted') and not unit.get('retired') and not q.held(unit)
            and not q.pending_effects(task), 'Held scope or ledger submission required')
    if 'spec' in unit:
        require(not q.gate(unit), 'Reconcile current schedule or dependency')
    check = dict(key=task, write=[f['path'] for f in record['files']],
                 inputs=list(record['inputs']),
                 resources=record.get('provides', []) + record.get('consumes', []))
    require(not q.scope_conflict(check), 'Reserved by a ledger task')


def reservation(task, owner, write, reads=(), *, provides=(), consumes=()):
    """Attach to the existing assignment before pickup. No second lock or grant."""
    write, reads = sorted(set(write)), sorted(set(reads))
    for p in write + reads:
        require(_path(p) == p, 'Noncanonical scope')
    require(write and not overlap(write, reads), 'Ambiguous write or input scope')
    return dict(task=identity(task), owner=identity(owner), write=write, inputs=reads,
                provides=sorted({identity(k) for k in provides}),
                consumes=sorted({identity(k) for k in consumes}))


def conflicts(first, second):
    """Report each disputed write with both parties. Readers can share inputs."""
    issues = []
    for a, b in ((first, second), (second, first)):
        for field, target in (('write','inputs'),('provides','consumes')):
            considered = b[target] + (b[field] if a is first else [])
            for x in a[field]:
                for y in considered:
                    if (overlap([x],[y]) if field=='write' else x == y):
                        issues.append(dict(kind=field, name=x, owner=a['owner'], task=a['task'],
                                           consumer=b['owner'], affected=b['task']))
    return issues


def _held(root, task, owner, claim, head):
    """Derive a private pickup reference from the actual current lease and checkpoint."""
    with _ledger(root, identity(owner)) as q:
        t = q.current(SimpleNamespace(claim=claim, head=head))
        require(t['key']==identity(task) and not q.pending_effects(task), 'Wrong or pending task')
        doc = q.read(t)
        require(doc['version']==t['spec']['version'] and doc['dependencies']==q.dependencies(t),
                'Checkpoint changed. Resume at the original ledger')
        assess(doc)
        return dict(task=task, owner=owner, generation=t['generation'], head=head,
                    scope=t['write'], next=t['next'], checkpoint=digest(doc['files']),
                    checks={c['name']:c['fingerprint'] for c in doc['checks'] if c['valid']})


def workspace(root, task, base, *, owner, claim, head, whole=False, destination=None):
    """Narrow work stays in its assigned stage. A whole-app copy has no ledger."""
    root = Path(root).resolve(strict=True)
    active = _held(root, task, owner, claim, head)
    require((destination is not None)==whole, 'An explicit whole-app scope needs a new location')
    tree = _tree(root, base)
    if not whole:
        return dict(active, base=base, kind='stage')
    require(all(mode in ('100644','100755') for mode,_,_ in tree.values()), 'Unsafe checkout mode')
    _public(tree)
    dest = Path(destination).resolve()
    require(not dest.is_relative_to(root), 'Use a new directory outside the authority')
    dest.mkdir(mode=0o700, exist_ok=False)
    # Do not add a worktree to the shared .git or copy the private project folder.
    _git(dest, 'init', '--quiet', '--template=')
    _git(dest, 'fetch', '--quiet', '--depth=1', '--no-tags', '--no-recurse-submodules',
         root.as_uri(), base)
    _git(dest, 'checkout', '--quiet', '--detach', base)
    require(_git(dest, 'rev-parse','HEAD').decode().strip()==base and
            not _git(dest,'status','--porcelain') and not (dest/'private').exists(),
            'Disposable checkout does not match the starting commit')
    return dict(active, base=base, kind='whole')


def handback(root, receipt, *, claim, destination):
    """Verify an isolated patch before the owner imports it to the assigned stage."""
    root, dest = Path(root).resolve(strict=True), Path(destination).resolve(strict=True)
    current = _held(root, receipt['task'], receipt['owner'], claim, receipt['head'])
    base = _oid(receipt['base'])
    require(receipt==dict(current,base=base,kind='whole') and not dest.is_relative_to(root),
            'Workspace no longer matches the claim')
    require(_git(dest,'rev-parse','HEAD').decode().strip()==base, 'Workspace moved')
    names = _git(dest, 'diff','--no-ext-diff','--name-only','--no-renames','-z',base,'--')
    names += _git(dest,'ls-files','--others','-z')
    paths = sorted({name.decode() for name in names.split(b'\0') if name})
    require(all(includes(p, current['scope']) for p in paths), 'Undeclared handback')
    return manifest(dest, base, paths)


def operation_state(root, task, owner, operation):
    """Resolve a lost local response without repeating or exposing a claim."""
    with _ledger(Path(root).resolve(strict=True), identity(owner)) as q:
        events = [event for event in q.history(identity(task)) if event['actor']==owner and
                  event['details'].get('operation')==identity(operation)]
        if not events:
            return 'unknown'
        row = q.db.execute('SELECT result IS NOT NULL FROM requests WHERE id=?', (operation,)).fetchone()
        return 'recorded' if row and row[0] else 'pending'


def handoff(root, task, base):
    """Read an accepted current ledger head. A published or partial draft cannot enter."""
    root = Path(root).resolve(strict=True)
    with _ledger(root, 'github-reader') as q:
        t = q.get(identity(task))
        require(t['key']==task and t['state']=='accepted' and q.accepted(t)
                and t.get('adopted') and not q.gate(t) and not q.scope_conflict(t)
                and not q.pending_effects(task), 'Not a current, eligible acceptance')
        verdict, sub, doc = t['verdict'], t['submission'], q.read(t)
        writer, reviewer = sub['writer'], verdict['by']
        q.actor = reviewer
        q.reviewer(t)
        publisher = t.get('publisher')
        require(q.permitted(t,writer) and (not publisher or publisher in q.roles_for(writer)
                or publisher=='@'+writer), 'Writer or publisher permission revoked')
        assess(doc)
        require(doc.get('published') and sub['partial'] is False and verdict['accepted'] is True
                and t['head']==t['snapshot']==verdict['head']==sub['head']+1
                and t['generation']==doc['generation']==sub['generation']
                and verdict['manifest']==sub['manifest']==digest(doc['files'])
                and doc['writer']==verdict['writer']==writer
                and t['adopted']==doc['version']
                and t['accepted_deps']==doc['dependencies']==q.dependencies(t)
                and proven(doc) and verdict['checks']==[c['name'] for c in doc['checks']],
                'Stale publication, checks or verdict')
        paths = changed(doc['base'], doc['files'])
        require(all(includes(p,t['write']) for p in paths), 'Changed read-only input')
        files, inputs = [], {}
        _public(set(doc['base']) | set(doc['files']))
        with q.files._root() as fd, _directory(fd, q.files.private / 'blobs') as blobs:
            for p in sorted(set(doc['base']) | set(doc['files'])):
                if p in paths:
                    def read(which):
                        token = doc[which].get(p)
                        return _hash_mode(_blob(blobs, token) if token else None)
                    before, prior = read('base')
                    after, mode = read('files')
                    files.append(dict(path=p, before=before, before_mode=prior, after=after, mode=mode))
                else:
                    inputs[p] = _hash_mode(_blob(blobs, doc['files'][p]))[0]
        data = dict(task=task, revision=t['spec']['version'], owner=writer,
                    outcome=t['spec']['title'], base=base, files=files, inputs=inputs,
                    checks={c['name']:c['fingerprint'] for c in doc['checks']},
                    dependencies={k:digest(v) for k,v in doc['dependencies'].items()},
                    provides=t['resources'], receipt=digest([doc, sub, verdict, t['head']]))
        data['decision'] = dict(by=reviewer, accepted=True, pin=pin(data))
        return _request(root, data, 'handoff', reviewer)


def revalidate(root, request, *, record=None, reviewer=None):
    """Read again at consumption. Direct receipt and reviewer must be supplied anew."""
    if request.get('source') == 'handoff':
        current = handoff(root, request['task'], request['base'])
    else:
        require(request.get('source') == 'direct' and record is not None and reviewer,
                'Reload the owner receipt and current reviewer')
        current = direct(root, record, reviewer=reviewer)
    require(current == request, 'Submission changed after acceptance')
    return current


def candidates(requests, *, consumed=()):
    """Group revalidated requests once. The caller owns the durable integration lock."""
    by_task = {}
    consumed = set(consumed)
    for req in requests:
        require(req.get('source') in ('direct', 'handoff') and
                req['id'] == digest({k: v for k, v in req.items() if k != 'id'}),
                'Changed request')
        require(by_task.setdefault(req['task'], req) == req, 'Conflicting decisions')
    result = []
    for task, req in sorted(by_task.items()):
        group = {task, *req.get('coupled', [])}
        require(group <= by_task.keys(), 'Awaiting coupled decision')
        entries = [by_task[key] for key in sorted(group)]
        require(all({r['task'], *r.get('coupled', [])}==group and r['base']==req['base']
                    for r in entries), 'Inconsistent coupled decision')
        if task != min(group):
            continue
        ids = {r['id'] for r in entries}
        require(not ids & consumed or ids <= consumed, 'Partially consumed group')
        if ids <= consumed:
            continue
        for index, item in enumerate(entries):
            for earlier in entries[:index]:
                require(not overlap([f['path'] for f in earlier['files']],
                                    [f['path'] for f in item['files']]), 'Competing writes')
        result.append(entries)
    return result
