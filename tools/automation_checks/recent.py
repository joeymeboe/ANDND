#!/usr/bin/env python3
"""Collect a time-bounded, read-only review of ANDND work. No tests or approvals run."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
from hashlib import sha256
import json
import math
import os
from pathlib import Path
import sys
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from automation import ROOT, observation, slug
from automation_checks.meter import measurement, summary

LOCAL = ZoneInfo('America/Denver')
AREAS = ('design/production', 'evidence/production', 'game', 'campaign', 'tools', 'tests', 'android/src')
SKIP = {'private', 'node_modules', '__pycache__', 'saves', 'players', 'secrets', 'accounts'}
SCRIPTS = {'.py', '.cjs', '.sh'}
COPIES = {'base', 'original', 'snapshot', 'staged', 'staging', 'stage', 'game', 'campaign',
          'tests', 'node_modules', 'android', 'design', 'tools', 'public', 'work', 'patch', 'src'}


def files(directory, start, end, handoff=False):
    """Only inspect regular files. Ignore snapshots of entire projects in handoff trees."""
    if directory.is_symlink() or not directory.is_dir():
        return
    for root, dirs, paths in os.walk(directory):
        dirs[:] = sorted(n for n in dirs if n not in SKIP and not n.startswith('.')
                         and not (handoff and (n in COPIES or n.startswith('stage-next-'))))
        for name in sorted(paths):
            path = Path(root, name)
            if name.startswith('.') or path.is_symlink() or not path.is_file():
                continue
            if start <= path.stat().st_mtime < end:
                yield path


def note_rows(tree, master, extra, roster, root):
    rows = []
    agents = set(roster)
    for src, paths in (('ledger', master), ('supplement', extra)):
        for path in sorted(paths):
            rel = path.relative_to(root / 'private').as_posix()
            fallback = rel.split('/')[1] if src == 'supplement' and rel.count('/') >= 2 else ''
            try:
                data = json.loads(path.read_text())
                for n, row in enumerate(data if isinstance(data, list) else [data], 1):
                    owner = fallback if fallback in agents else 'unattributed'
                    key, repeat, task, agent, solution, status = observation(row, owner)
                    if 'agent' in row:
                        agents.add(agent)
                    rows.append(dict(task=task, agent=agent, source=src, origin=f'{rel}@{n}',
                                     inferred='agent' not in row, key=key, repeat=repeat,
                                     solution=solution, status=status))
            except (ValueError, KeyError, TypeError, AttributeError) as exc:
                raise ValueError(f'Invalid automation record in {tree}/{path.name}, check row format') from exc
    return rows


def summarize(tree, rows, roster):
    # Never merge different trees by task number or close a different solution under the same key.
    entries = {}
    for row in rows:
        key = (row['key'], row['solution'])
        if key not in entries:
            digest = sha256(json.dumps([tree, *key], ensure_ascii=False).encode()).hexdigest()
            entries[key] = dict(id=digest[:16], repeat=row['repeat'], solution=key[1],
                                status='proposed', sources=[], key=key[0])
        entry = entries[key]
        if row['status'] == 'implemented':
            entry['status'] = 'implemented'
        entry['sources'].append({k: row[k] for k in ('agent', 'task', 'origin', 'inferred', 'status')})
    seen = Counter(r['agent'] for r in rows)
    return dict(notes=len(rows), sources=dict(Counter(r['source'] for r in rows)),
                byStatus=dict(Counter(r['status'] for r in rows)),
                groups=len(set(k for k, _ in entries)),
                actions=dict(Counter(g['status'] for g in entries.values())),
                byAgent=dict(seen), unmatchedContributors=sorted(set(roster) - seen.keys()),
                rosterAvailable=bool(roster), inferred=sum(r['inferred'] for r in rows),
                usage=roster, solutions=sorted(entries.values(), key=lambda g: g['id']))


def usage(path):
    if path.is_symlink() or not path.is_file():
        return {}
    data = json.loads(path.read_text())
    if not isinstance(data, dict):
        raise ValueError('Invalid run counter summary')
    # Counts are contextual to their original run. Never add them across overlapping runs.
    return {slug(k): measurement(row, historical=True) for k, row in data.items()}


def collect(root, start, end, include=()):
    if not math.isfinite(start) or not math.isfinite(end) or start >= end:
        raise ValueError('Expected a finite non-empty time window')
    private = root / 'private'
    ledger = private / 'automation-reports'
    if private.is_symlink() or ledger.is_symlink():
        raise ValueError('Unexpected linked source')
    include = {slug(name) for name in include}
    trees = {}
    repeated = defaultdict(list)
    branches = {slug(p.name) for p in ledger.glob('*') if p.is_dir() and not p.is_symlink()
                and not p.name.startswith('.')}
    for tree in sorted(branches | include):
        primary = [p for p in files(ledger / tree, start, end)
                   if p.parent == ledger / tree and p.suffix == '.json']
        extras, roster = [], {}
        if tree in include:
            folder = private / tree
            if tree in SKIP or folder.is_symlink() or not folder.is_dir():
                raise ValueError('Expected an existing handoff directory')
            collected = folder / 'implementation-usage.json'
            roster = usage(collected) if collected.exists() else summary(folder)
            for path in files(folder, start, end, handoff=True):
                if path.name == 'automation.json':
                    extras.append(path)
                elif path.suffix in SCRIPTS:
                    repeated[path.name].append(path.relative_to(private).as_posix())
        if primary or tree in include:
            trees[tree] = summarize(tree, note_rows(tree, primary, extras, roster, root), roster)
    touched = {a: sorted(p.relative_to(root).as_posix() for p in files(root / a, start, end))
               for a in AREAS if not any((root / part).is_symlink() for part in Path(a).parents)}
    ids = [s['id'] for tree in trees.values() for s in tree['solutions']]
    if len(ids) != len(set(ids)):
        raise ValueError('Ambiguous solution ID')
    return dict(start=datetime.fromtimestamp(start, LOCAL).isoformat(),
                endExclusive=datetime.fromtimestamp(end, LOCAL).isoformat(),
                trees=trees, touched=touched,
                repeatedScripts={k: v for k, v in sorted(repeated.items()) if len(v) > 1})


def report(data):
    yield '# Automation review'
    yield f"\n{data['start']} through {data['endExclusive']} (end exclusive, Denver)."
    yield '\nImplementation status comes from the contributor. A reported solution still needs evidence.'
    for name, stats in data['trees'].items():
        yield f"\n## {name}"
        yield (f"\n{stats['notes']} observations, {stats['groups']} repeated activities, "
               f"{stats['actions'].get('implemented',0)} reported implementations, "
               f"{stats['actions'].get('proposed',0)} proposals.")
        if not stats['rosterAvailable']:
            yield '\nRun counters unavailable. No roster supplied. Contributor coverage unknown.'
        elif stats['unmatchedContributors']:
            yield '\nNo matching note under ' + ', '.join(stats['unmatchedContributors']) + '.'
        if stats['usage']:
            yield '\nWhole-run counters may overlap other work and extend outside this review window.'
        for agent, row in sorted(stats['usage'].items()):
            counts = measurement(row, historical=True)
            if counts.get('status') == 'unavailable':
                yield f'\n- {agent} · usage unavailable'
            else:
                flag = ' · provisional' if counts.get('provisional') else ''
                unit = 'call' if counts['calls'] == 1 else 'calls'
                yield (f"\n- {agent} · {counts['calls']:,} {unit} · {counts['fresh']:,} uncached input · "
                       f"{counts['cached']:,} cached input · {counts['out']:,} output{flag}")
        if stats['byAgent'].get('unattributed'):
            yield '\nCheck unattributed branch notes before assigning work.'
        for row in stats['solutions']:
            if row['status'] == 'proposed':
                tasks = ', '.join(sorted({s['agent'] + ' ' + s['task'] for s in row['sources']}))
                yield f"\n- [{row['id']}] **{tasks}** · {row['repeat']} — {row['solution']}"
    yield '\n## Independent signals'
    yield '\nSame names are leads for comparison. They do not prove duplicate code.'
    for name, paths in data['repeatedScripts'].items():
        yield f'\n- {name} × {len(paths)}'
    yield '\nSurviving file timestamps are evidence of activity only.'
    for area, paths in data['touched'].items():
        yield f'\n- {area} · {len(paths)}'


def cli():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--hours', type=float, default=4, help='Lookback in hours, default 4')
    parser.add_argument('--end', help='Exclusive ISO date-time with numeric offset, defaults to now')
    parser.add_argument('--include', nargs='+', type=slug, default=[],
                        help='Named project handoffs under private/ with supplemental notes, e.g. windfall')
    parser.add_argument('--save', type=slug, help='New private/automation-audits/NAME folder')
    args = parser.parse_args()
    try:
        end = datetime.fromisoformat(args.end) if args.end else datetime.now(LOCAL)
        if not end.tzinfo:
            raise ValueError('Use an explicit offset with --end')
        data = collect(ROOT, end.timestamp()-args.hours*3600, end.timestamp(), args.include)
        if args.save:
            os.umask(0o077)
            base = ROOT / 'private/automation-audits'
            if base.is_symlink():
                raise ValueError('Linked output directory')
            output = base / args.save
            output.mkdir(parents=True, exist_ok=False, mode=0o700)
            (output / 'audit.json').write_text(json.dumps(data, indent=2, ensure_ascii=False)+'\n')
            (output / 'review.md').write_text('\n'.join(report(data))+'\n')
            print(output.relative_to(ROOT))
        else:
            print('\n'.join(report(data)))
    except (ValueError, OSError, OverflowError, argparse.ArgumentTypeError) as exc:
        parser.error(str(exc))


if __name__ == '__main__':
    cli()
