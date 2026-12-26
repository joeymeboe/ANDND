"""Turn-local state. No transcript, prompt, claim token, shell text or tool output is persisted."""
from contextlib import contextmanager
import fcntl
import json
import os
from pathlib import Path
import secrets
import tempfile
import time

from handoffs.store import digest, regular, require
from .policy import choose, proofs, HOLDS, NAME
from .sources import snapshot, proof, present, gates

STARTS = ('UserPromptSubmit', 'SubagentStart')
STOPS = ('Stop', 'SubagentStop')
ENDS = ('Interrupt', 'SessionEnd')
EVENTS = STARTS + STOPS + ENDS


def folder(root):
    path = root / 'private' / 'stop-hook'
    require(path.resolve() == path, 'unsafe hook directory')
    path.mkdir(mode=0o700, exist_ok=True)
    require(path.stat().st_uid == os.getuid() and not path.stat().st_mode & 0o077,
            'expected private hook directory')
    return path


def atomic(path, body):
    with tempfile.NamedTemporaryFile('w', dir=path.parent, delete=False) as out:
        out.write(body)
        out.flush()
        os.fsync(out.fileno())
    os.replace(out.name, path)


@contextmanager
def state(root):
    home = folder(root)
    lock = home / 'lock'
    regular(lock)
    with os.fdopen(os.open(lock, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600), 'r+') as fd:
        fcntl.flock(fd, fcntl.LOCK_EX)
        path = home / 'state.json'
        regular(path)
        if path.exists():
            data = json.loads(path.read_bytes())
            require(data['root'] == digest(str(root)) and data['v'] == 1, 'wrong state')
        else:
            data = dict(v=1, root=digest(str(root)), turns={}, routes={
                name: dict(observed=0, prompts=0, resumed=0, duplicates=0, stalled=0,
                           pilot=False, enabled=False) for name in STOPS})
        before = digest(data)
        yield data
        if digest(data) != before:
            atomic(path, json.dumps(data, separators=(',', ':')))


def current(home, row):
    epoch = home / row['session']
    return epoch.is_file() and not epoch.is_symlink() and epoch.read_text() == row['epoch']


def lookup(home, data, ref):
    row = data['turns'][ref]
    require(current(home, row), 'superseded turn')
    # A native child may have its own thread ID or share the parent session.
    threads = {digest(value) for name in ('CODEX_SESSION_ID', 'CODEX_THREAD_ID')
               if (value := os.environ.get(name))}
    require((row['session'] in threads or row['child'] in threads), 'different Codex session')
    return row


def register(root, ref, spec, pilot=False):
    with state(root) as data:
        row = lookup(folder(root), data, ref)
        require('spec' not in row and not row.get('closed'), 'already bound or ended')
        require(not pilot or spec['limit'] in (None, 1), 'pilot is single-use')
        if pilot:
            spec['limit'] = 1
        steps = snapshot(root, spec)
        row.update(spec=spec, pilot=pilot, used=[], previous=[])
        return {'route': row['route'], 'units': len(steps),
                'mode': 'pilot' if pilot else 'active' if data['routes'][row['route']]['enabled']
                else 'observe'}


def checkpoint(root, ref, slot, *, done=None, hold=None, owner=None, clears=None):
    with state(root) as data:
        row = lookup(folder(root), data, ref)
        spec = row['spec']
        require(not row.get('closed') and any(k+':'+op == slot for k, op in spec['slots']),
                'not an active assignment')
        if done:
            # Completion here is local delivery only. Never approve a schedule or a claim.
            require(not spec['plan'] and 'claims' not in spec, 'update the original source')
            mark = dict(kind='done', path=done, pin=proof(root, done))
        else:
            require(hold in HOLDS and owner and clears and NAME.fullmatch(owner)
                    and NAME.fullmatch(clears), 'need blocker owner and clearance ID')
            mark = dict(kind=hold, owner=owner, clears=clears)
        require(slot not in spec['marks'], 'do not overwrite a disposition')
        spec['marks'][slot] = mark


def event_identity(raw):
    name = raw['hook_event_name']
    require(name in EVENTS, 'unknown event')
    def field(key):
        value = raw[key]
        require(isinstance(value, str) and 0 < len(value) <= 256, 'missing identity')
        return digest(value)
    sid = field('session_id')
    child = field('agent_id') if name.startswith('Subagent') else None
    return name, sid, child, field('turn_id') if name != 'SessionEnd' else None


def permit(home, root, raw):
    cwd = Path(raw['cwd'])
    if not cwd.is_absolute() or cwd.resolve(strict=True) != cwd or not cwd.is_relative_to(root):
        return False
    while cwd != root:
        if present(cwd / '.git'):
            return False
        cwd = cwd.parent
    return not present(home / 'DISABLED') and raw.get('permission_mode') in (
        'default', 'acceptEdits', 'dontAsk', 'bypassPermissions')


def on_start(turns, name, sid, child, turn, epoch):
    # A new main prompt replaces every prior binding in the same family, including children.
    for ref, old in list(turns.items()):
        if old['session'] == sid and (not child or old['child'] == child):
            del turns[ref]
    ref = secrets.token_hex(12)
    turns[ref] = dict(session=sid, child=child, turn=turn, epoch=epoch,
                      route='SubagentStop' if child else 'Stop')
    return {'hookSpecificOutput': {'hookEventName': name, 'additionalContext':
            f'ANDND turn reference {ref}. For authorized execution only, use the project '
            'Stop hook pickup instructions in AGENTS.md. This reference grants no work.'}}


def stop(root, home, row, stats, active):
    if not row or 'spec' not in row or type(active) is not bool or not current(home, row):
        return {}
    if row.get('closed') or active != bool(row['used']):
        stats['duplicates'] += 1
        return {}
    spec = row['spec']
    steps = snapshot(root, spec)
    decision = choose(steps, spec['role'], row['used'], row['previous'], spec['limit'])
    stats['observed'] += 1
    stats['last'] = decision.code
    if active:
        if set(row['previous']) < proofs(steps):
            stats['resumed'] += 1
            if row['pilot'] and decision.code == 'finished':
                stats['pilot'] = True
        else:
            stats['stalled'] += 1
    if decision.step is None or not (row['pilot'] or stats['enabled']):
        row['closed'] = True
        return {}
    if snapshot(root, spec) != steps or not current(home, row):
        row['closed'] = True
        stats['last'] = 'changed'
        return {}
    row['used'].append(decision.step.slot)
    row['previous'] = sorted(proofs(steps))
    stats['prompts'] += 1
    return decision.reply()


def handle(root, raw):
    name, sid, child, turn = event_identity(raw)
    home = folder(root)
    epoch_file = home / sid
    if name == 'UserPromptSubmit' or name in ENDS:
        # Invalidate the whole family even when an earlier stop is waiting on the ledger.
        atomic(epoch_file, secrets.token_hex(12))
    if not epoch_file.is_file() or epoch_file.is_symlink():
        return {}
    epoch = epoch_file.read_text()
    reply = {}
    with state(root) as data:
        turns = data['turns']
        if name in ENDS:
            data['turns'] = {k: r for k, r in turns.items() if r['session'] != sid}
            if name == 'SessionEnd' and epoch_file.read_text() == epoch:
                epoch_file.unlink()
        elif permit(home, root, raw) and epoch_file.read_text() == epoch:
            if name in STARTS:
                if child and not any(r['session'] == sid and not r['child'] and
                                     r['epoch'] == epoch for r in turns.values()):
                    return {}
                reply = on_start(turns, name, sid, child, turn, epoch)
            else:
                row = next((r for r in turns.values() if r['session'] == sid and
                            r['child'] == child and r['turn'] == turn and r['route'] == name), None)
                reply = stop(root, home, row, data['routes'][name], raw.get('stop_hook_active'))
    # The reservation is durable before stdout. Never send if invalidated while committing.
    if reply.get('decision') and (not current(home, row) or gates(root, row['spec'], time.time())):
        return {}
    return reply
