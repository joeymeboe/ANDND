#!/usr/bin/env python3
"""Finish one native ANDND rollout pilot. This is an operator command, never a hook."""
import argparse
from hashlib import sha256
import json
import math
from pathlib import Path
import re
import signal
import sqlite3
import sys
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
from handoffs.store import regular, require
from stop_hook import config, main, policy, session, sources

BATCH = 'stop-hook-live-r1'
EVIDENCE = 'evidence/production/stop-hook/r1/'
CHECK = '3.2:check'
PILOTS = {
    'Stop': ('chat2', 'coordinator', {CHECK: EVIDENCE + 'main-check.md'}),
    'SubagentStop': ('rollout', 'writer', {
        '3.3:write': 'tools/stop_hook/activate.py', CHECK: EVIDENCE + 'subagent-check.md'}),
}


def definitions(root):
    path = root / '.codex/hooks.json'
    regular(path)
    require(path.resolve(strict=True) == path, 'unsafe configuration')
    raw = path.read_bytes()
    require(config.stage(root, raw) == json.loads(raw, object_pairs_hook=main.unique),
            'definitions changed')
    return sha256(raw).hexdigest()


def inspect(root, data, route, initial):
    actor, role, paths = PILOTS[route]
    matches = [(key, row) for key, row in data['turns'].items()
               if row['route'] == route and row.get('pilot') is True
               and row['spec']['batch'] == BATCH]
    require(len(matches) == 1, 'missing or ambiguous pilot')
    key, row = matches[0]
    spec, stats = row['spec'], data['routes'][route]
    expected = sources.assignment(root, actor, BATCH, role, jobs=paths, limit=1)
    home = session.folder(root)
    require(dict(spec, marks={}) == expected and bool(row['child']) == (route == 'SubagentStop')
            and re.fullmatch('[a-f0-9]{64}', row['session']) and session.current(home, row),
            'stale or changed binding')
    identity = (key, row['session'], row['child'], row['turn'], row['epoch'], definitions(root))
    require(identity == initial.setdefault('identity', identity), 'pilot changed while waiting')
    steps = sources.snapshot(root, spec)
    require(all(s.state in ('ready', 'done') for s in steps), 'blocked or stale evidence')
    require(not sources.present(home / 'holds/stop-hook') and session.current(home, row)
            and not sources.gates(root, spec, time.time()), 'late stop')
    marks = spec['marks']
    require(set(marks) <= paths.keys() and all(m['kind'] == 'done' and m['path'] == paths[k]
            for k, m in marks.items()), 'unexpected evidence')
    for step in steps:
        if step.proof:
            require(step.proof == initial.setdefault(step.slot, step.proof), 'proof changed')
        else:
            require(step.slot not in initial, 'proof withdrawn')

    # These are the only three possible snapshots of this one-prompt installation.
    finished = row.get('closed') is True
    prompted = row['used'] == [CHECK]
    phase = 2 if finished else int(prompted)
    counters = dict(observed=phase, prompts=int(phase > 0), resumed=int(finished),
                    stalled=0, duplicates=0, pilot=finished)
    if phase:
        counters['last'] = 'finished' if finished else 'next'
    require(all(type(stats[k]) is type(v) and stats[k] == v for k, v in counters.items())
            and (phase or 'last' not in stats) and phase >= initial.get('phase', 0),
            'unexpected native counters')
    initial['phase'] = phase
    previous = [s for s in steps if s.slot != CHECK]
    require(row['used'] == ([CHECK] if phase else []) and (phase or CHECK not in marks)
            and (not phase or all(s.state == 'done' for s in previous))
            and row['previous'] == (sorted(policy.proofs(previous)) if phase else []),
            'unverified continuation')
    if not finished:
        return None
    result = policy.choose(steps, role, row['used'], row['previous'], spec['limit'])
    require(result.code == 'finished' and set(marks) == paths.keys(), 'missing final proof')
    pins = dict(definitions=identity[-1], output=marks[CHECK]['pin'])
    if previous:
        pins['implementation'] = previous[0].proof
    observed = {k: stats[k] for k in counters}
    return json.dumps(dict(route=route, sha256=pins, **observed), indent=2, sort_keys=True) + '\n'


def activate(root, route, wait=0):
    require(math.isfinite(wait) and wait >= 0 and route in PILOTS, 'bad request')
    deadline, initial = time.monotonic() + wait, {}
    path = root / EVIDENCE / (route + '.json')
    while True:
        with session.state(root) as data:
            receipt = inspect(root, data, route, initial)
            stats = data['routes'][route]
            prior = data.get('activated', {}).get(route)
            require(path.resolve() == path, 'unsafe evidence path')
            regular(path)
            if prior is not None:
                require(stats['enabled'] is True and receipt and path.read_bytes() == receipt.encode()
                        and sha256(receipt.encode()).hexdigest() == prior, 'disabled or changed')
                return 'already-enabled'
            require(stats['enabled'] is False and not path.exists(), 'prior installation')
            if receipt:
                path.parent.mkdir(parents=True, exist_ok=True)
                session.atomic(path, receipt)
                require(path.read_bytes() == receipt.encode() and inspect(root, data, route, initial) == receipt,
                        'changed before activation')
                data.setdefault('activated', {})[route] = sha256(receipt.encode()).hexdigest()
                stats['enabled'] = True
                return 'activated'
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            return 'pending'
        time.sleep(min(remaining, 0.25))


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('route', choices=session.STOPS)
    cli.add_argument('--wait', type=float, default=0)
    args = cli.parse_args()
    # Bound lock contention too. Immediate mode makes just one local attempt.
    signal.signal(signal.SIGALRM, main.timeout)
    try:
        require(math.isfinite(args.wait) and args.wait >= 0, 'invalid wait')
        signal.setitimer(signal.ITIMER_REAL, args.wait or 0.25)
        status = activate(ROOT, args.route, args.wait)
    except TimeoutError:
        status = 'pending'
    except (ValueError, KeyError, TypeError, AttributeError, OverflowError, sqlite3.Error, OSError):
        status = 'refused'
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
    print(json.dumps(dict(route=args.route, status=status,
                          enabled=True if status in ('activated', 'already-enabled') else None)))
    sys.exit({'refused': 1, 'pending': 75}.get(status, 0))
