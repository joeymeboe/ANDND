"""Read the existing ANDND grants, checks and task dependencies without acquiring a claim."""
from contextlib import contextmanager, closing
from hashlib import sha256
from pathlib import Path
import re
import sqlite3
import time

from automation_checks.tree import records
from handoffs.queue import Queue
from handoffs.store import digest, location, regular, require
from .policy import Step, NAME, ROLES, valid_key

NODE = re.compile(r'root|[1-9]\d*(?:\.[1-9]\d*)*')
STATES = {'planned', 'ready', 'blocked', 'in_progress', 'awaiting_verification', 'complete'}


def public(root, path, schedule=False):
    p = Path(path)
    prefixes = {'design'} if schedule else {'tools', 'design', 'tests', 'evidence'}
    require(p.parts and p.parts[0] in prefixes and valid_key(path), 'public reference required')
    if schedule:
        require(p.suffix == '.md', 'expected Markdown')
    if p.parts[0] == 'evidence':
        require(path.startswith('evidence/production/'), 'use production evidence')
    f = root / p
    require(f.resolve(strict=True) == f and f.is_file() and f.stat().st_size <= 4_000_000,
            'invalid reference')
    return f.read_bytes()


def proof(root, path):
    body = public(root, path)
    require(body.strip(), 'empty evidence')
    return sha256(body).hexdigest()


@contextmanager
def authority(root, actor):
    path = location(root) / 'ledger.db'
    regular(path)
    with closing(sqlite3.connect(path.as_uri() + '?mode=ro', uri=True, timeout=0)) as db:
        db.execute('PRAGMA query_only=ON')
        db.execute('BEGIN')
        yield Queue(db, root, actor)


def schedule(root, path):
    rows = records(public(root, path, True).decode('utf-8'))
    require(rows, 'no schedule')
    for key, row in rows.items():
        require(NODE.fullmatch(key), 'invalid schedule key')
        state = row.get('Status', row.get('State'))
        needs = row.get('Needs', row.get('Depends'))
        require(state in STATES and needs, 'unsupported schedule')
        row['state'] = state
        row['depends'] = [] if needs in ('—', '–', '-') else re.split(r'[,\s]+', needs)
    return rows


def layout(rows):
    # Changing the assignment, owner or dependency graph invalidates the binding.
    return digest({k: {n: v for n, v in r.items() if n not in
                       ('Status', 'State', 'state', 'Evidence', 'Execution', 'Result')}
                   for k, r in rows.items()})


def plan_key(path):
    name = Path(path).stem
    if Path(path).parent == Path('design'):
        return 'earlier/' + name.removesuffix('-brain-tree')
    if Path(path).parent.name == 'death-house':
        return 'death-house/' + name
    return 'production/' + name if name.isdecimal() else name


def assignment(root, actor, batch, role, *, plan=None, only=(), whole=False,
               claims=(), jobs=(), budgeted=False, deadline=None, limit=None):
    """Called only on deliberate execution pickup. A project backlog is never a work grant."""
    require(NAME.fullmatch(actor) and NAME.fullmatch(batch) and role in ROLES, 'bad scope')
    require(sum(map(bool, (plan, claims, jobs))) == 1, 'choose exactly one source')
    require(limit is None or limit > 0, 'invalid continuation limit')
    require(plan or not (whole or only), 'selection requires a plan')
    spec = dict(actor=actor, batch=batch, role=role, plan=plan, budgeted=budgeted,
                deadline=deadline, limit=limit, slots=[], marks={})
    if plan:
        rows = schedule(root, plan)
        require(whole != bool(only), 'use --all or --only')
        spec.update(layout=layout(rows), prefix=plan_key(plan))
        for key in rows if whole else only:
            require(key in rows, 'unknown schedule ID')
            op = 'join' if rows[key].get('Depth') in ('0', '1') and any(
                r.get('Parent') == key for r in rows.values()) else 'work'
            spec['slots'].append([key, op])
    elif claims:
        with authority(root, actor) as q:
            spec['claims'] = {}
            for key in claims:
                t = q.get(key)
                require(t['key'] == key and t.get('adopted'), 'need an adopted work ID')
                spec['claims'][key] = [t['generation'], t['spec']['version']]
                spec['slots'].append([key, 'work' if t['state'] == 'claimed' else 'claim'])
    else:
        for job in jobs:
            key, sep, op = job.partition(':')
            require(NAME.fullmatch(key) and op != 'claim', 'use --claims for adopted units')
            spec['slots'].append([key, op if sep else 'work'])
    require(spec['slots'] and len(set(map(tuple, spec['slots']))) == len(spec['slots']),
            'need a finite, unique scope')
    for key, op in spec['slots']:
        require(valid_key(key) and op in ROLES[role], 'invalid work ID or operation for role')
    return spec


def claim_step(q, key, op, pin, now):
    t = q.get(key)
    if q.held(t) or q.pending_effects(key) or q.gate(t):
        return Step(key, op, 'held')
    if t['spec']['version'] != pin[1] or t['generation'] != pin[0]:
        return Step(key, op, 'transfer')
    if q.accepted(t):
        return Step(key, op, 'done', digest([t['head'], pin]))
    if op == 'claim':
        return Step(key, op, 'unavailable' if q.unavailable(t) else 'ready')
    lease = t.get('lease', {})
    if (t['state'] != 'claimed' or lease.get('actor') != q.actor or
            not q.permitted(t) or lease['until'] <= now):
        return Step(key, op, 'transfer')
    return Step(key, op, 'active')


def plan_step(q, spec, rows, key, op):
    row = rows[key]
    full = spec['prefix'] + '/' + key
    lineage = {spec['prefix'] + '/root', spec['prefix'], full}
    while '.' in full.rsplit('/', 1)[-1]:
        full = full.rsplit('.', 1)[0]
        lineage.add(full)
    t = q.tasks.get(spec['prefix'] + '/' + key)
    if lineage.intersection(q.meta['holds']) or (t and (q.held(t) or t.get('adopted') or
            t.get('lease') or t.get('retired') or q.pending_effects(t['key']))):
        return Step(key, op, 'held')
    if row.get('Chat') and 'chat' + row['Chat'] != spec['actor']:
        return Step(key, op, 'other-owner')
    if row.get('Owner','').startswith('@') and row['Owner'] != '@' + q.actor:
        return Step(key, op, 'other-owner')
    state = row['state']
    if state == 'complete':
        evidence = row.get('Evidence', '')
        # A timestamp or a rewritten note must not buy another automatic prompt.
        refs = re.findall(r'\]\(([^)#]+)', evidence)
        for ref in refs:
            if ref.startswith(('https:', 'http:', '/')):
                continue
            candidate = (q.root / spec['plan']).parent / ref
            try:
                path = candidate.resolve().relative_to(q.root).as_posix()
                if path.startswith('evidence/production/'):
                    return Step(key, op, 'done', proof(q.root, path))
            except (OSError, ValueError):
                continue
        return Step(key, op, 'done')
    if state in ('blocked', 'awaiting_verification'):
        return Step(key, op, 'source-blocked' if state == 'blocked' else 'review')
    if any(rows.get(d, {}).get('state') != 'complete' for d in row['depends']):
        return Step(key, op, 'dependency')
    return Step(key, op, 'active' if state == 'in_progress' else 'ready')


def present(path):
    return path.is_symlink() or path.exists()


def gates(root, spec, now):
    run = root / 'private' / spec['batch']
    home = root / 'private' / 'stop-hook'
    if any(present(home / flag) for flag in ('DISABLED', 'PAUSE', 'STOP')):
        return 'disabled'
    if run.is_symlink() or any(present(run / flag) for flag in
                               ('PAUSE', 'STOP', 'DRAIN', 'RESERVE', 'CANCEL')):
        return 'pause'
    if spec['deadline'] is not None and now >= spec['deadline']:
        return 'expired'
    if spec['budgeted'] and now >= spec.get('budget_until', 0):
        return 'budget'
    for name in (spec['batch'], spec.get('prefix')):
        if name and present(home / 'holds' / name):
            return 'held'
    return None


def snapshot(root, spec, now=None):
    now = time.time() if now is None else now
    block = gates(root, spec, now)
    if block:
        return [Step(k, op, block) for k, op in spec['slots']]
    rows = schedule(root, spec['plan']) if spec['plan'] else None
    if rows and layout(rows) != spec['layout']:
        return [Step(k, op, 'revision') for k, op in spec['slots']]
    result = []
    with authority(root, spec['actor']) as q:
        for key, op in spec['slots']:
            if op == 'check' and present(root / 'private' / spec['batch'] / 'TIMING'):
                item = Step(key, op, 'timing')
            elif {'*', spec['batch'], key}.intersection(q.meta['holds']):
                item = Step(key, op, 'held')
            elif rows:
                item = plan_step(q, spec, rows, key, op)
            elif 'claims' in spec:
                item = claim_step(q, key, op, spec['claims'][key], now)
            else:
                item = Step(key, op)
            mark = spec['marks'].get(item.slot)
            if mark and item.state in ('ready','active'):
                if mark['kind'] == 'done':
                    pin = proof(root, mark['path'])
                    item = (Step(key, op, 'done', pin) if pin == mark['pin']
                            else Step(key, op, 'stale-evidence'))
                else:
                    item = Step(key, op, mark['kind'])
            result.append(item)
    return result
