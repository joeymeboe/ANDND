#!/usr/bin/env python3
"""ANDND turn binding, safe stop decisions and local operator diagnostics."""
import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import signal
import sqlite3
import sys
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
from stop_hook import policy, session, sources
from handoffs.store import require


def instant(text):
    value = datetime.fromisoformat(text)
    if value.tzinfo is None:
        raise argparse.ArgumentTypeError('specify a UTC offset')
    return value.timestamp()


def parse(argv):
    p = argparse.ArgumentParser(description=__doc__)
    cmds = p.add_subparsers(dest='command', required=True)
    bind = cmds.add_parser('bind', help='Register an authorized execution assignment')
    bind.add_argument('ref')
    bind.add_argument('--agent', required=True)
    bind.add_argument('--batch', required=True)
    bind.add_argument('--role', choices=policy.ROLES, required=True)
    group = bind.add_mutually_exclusive_group(required=True)
    group.add_argument('--plan')
    group.add_argument('--claims', nargs='+')
    group.add_argument('--jobs', nargs='+', metavar='ID:OPERATION')
    selected = bind.add_mutually_exclusive_group()
    selected.add_argument('--all', action='store_true')
    selected.add_argument('--only', nargs='+')
    bind.add_argument('--deadline', type=instant)
    bind.add_argument('--limit', type=int)
    bind.add_argument('--budgeted', action='store_true')
    bind.add_argument('--pilot', action='store_true', help='One controlled continuation only')
    for cmd in ('mark', 'close', 'check', 'budget'):
        sub = cmds.add_parser(cmd)
        sub.add_argument('ref')
        if cmd == 'mark':
            sub.add_argument('slot', metavar='ID:OPERATION')
            what = sub.add_mutually_exclusive_group(required=True)
            what.add_argument('--done', metavar='EVIDENCE')
            what.add_argument('--hold', choices=sorted(policy.HOLDS))
            sub.add_argument('--owner')
            sub.add_argument('--clears')
        if cmd == 'budget':
            sub.add_argument('--allowed-until', type=instant, required=True)
    cmds.add_parser('status')
    for cmd in ('enable','disable'):
        sub = cmds.add_parser(cmd)
        sub.add_argument('route', choices=session.STOPS)
    return p.parse_args(argv)


def operate(root, opts):
    command = opts.command
    if command == 'bind':
        spec = sources.assignment(root, opts.agent, opts.batch, opts.role,
            plan=opts.plan, only=opts.only, whole=opts.all, claims=opts.claims, jobs=opts.jobs,
            limit=opts.limit, deadline=opts.deadline, budgeted=opts.budgeted)
        return session.register(root, opts.ref, spec, opts.pilot)
    if command == 'mark':
        session.checkpoint(root, opts.ref, opts.slot, done=opts.done, hold=opts.hold,
                           owner=opts.owner, clears=opts.clears)
        return {'marked': True}
    home = session.folder(root)
    with session.state(root) as data:
        if command == 'status':
            return {'routes': data['routes'], 'disabled': sources.present(home / 'DISABLED')}
        if command in ('enable', 'disable'):
            route = data['routes'][opts.route]
            require(command == 'disable' or route['pilot'], 'native pilot is still outstanding')
            route['enabled'] = command == 'enable'
            if command == 'disable':
                for row in data['turns'].values():
                    if row['route'] == opts.route:
                        row['closed'] = True
            return {'route': opts.route, 'enabled': route['enabled']}
        row = session.lookup(home, data, opts.ref)
        if command == 'close':
            row['closed'] = True
            if not row['child']:
                for other in data['turns'].values():
                    if other['session'] == row['session']:
                        other['closed'] = True
            return {'closed': True}
        require(not row.get('closed'), 'ended')
        spec = row['spec']
        if command == 'budget':
            require(spec['budgeted'] and opts.allowed_until > time.time(), 'missing current verdict')
            spec['budget_until'] = opts.allowed_until
            return {'budget_recorded': True}
        steps = sources.snapshot(root, spec)
        decision = policy.choose(steps, spec['role'], row['used'], row['previous'], spec['limit'])
        return {'decision': decision.code, 'next': decision.step.slot if decision.step else None,
                'operations': {s.slot:s.state for s in steps}, 'used': row['used']}


def unique(items):
    value = dict(items)
    if len(value) != len(items):
        raise ValueError('duplicate key')
    return value


def timeout(*_):
    raise TimeoutError


def hook():
    # Never expose input, internal exceptions, or arbitrary stderr as a continuation prompt.
    signal.signal(signal.SIGALRM, timeout)
    signal.setitimer(signal.ITIMER_REAL, 1.5)
    try:
        packet = sys.stdin.buffer.read(1024 * 1024 + 1)
        if len(packet) > 1024 * 1024:
            return {}
        raw = json.loads(packet, object_pairs_hook=unique)
        return session.handle(ROOT, raw)
    except Exception:
        return {}
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)


if __name__ == '__main__':
    os.umask(0o077)
    if sys.argv[1:] == ['event']:
        print(json.dumps(hook(), separators=(',', ':')))
    else:
        try:
            print(json.dumps(operate(ROOT, parse(sys.argv[1:])), sort_keys=True))
        except (ValueError, KeyError, TypeError, sqlite3.Error, OSError) as exc:
            if isinstance(exc, ValueError):
                raise SystemExit('Stop hook unavailable: ' + str(exc)) from None
            raise SystemExit('Stop hook unavailable. Check the active reference, scope and state.') from None
