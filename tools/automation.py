#!/usr/bin/env python3
"""Collect task observations and run relevant local checks at integration."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]

def text(value):
    if not isinstance(value, str) or not value.strip():
        raise ValueError("Blank observation")
    return " ".join(value.split())

def slug(value):
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.-]{0,96}", value):
        raise argparse.ArgumentTypeError("Use a short name, without directory separators")
    return value

def record(folder, observation):
    # Immutable per-task contributions avoid a shared read/modify/write race.
    encoded = json.dumps(observation, sort_keys=True, ensure_ascii=False).encode()
    name = hashlib.sha256(encoded).hexdigest() + '.json'
    folder.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=folder,delete=False) as tmp:
        tmp.write(encoded)
    os.replace(tmp.name,folder/name)

def observation(row, default_agent):
    """Use one identity and validation rule for a single tree or a time window."""
    task = text(row['task'])
    agent = text(row.get('agent', default_agent))
    status = row['status']
    if status not in ('implemented', 'proposed'):
        raise ValueError("Invalid status")
    repeat, solution = text(row['repeat']), text(row['solution'])
    key = re.sub(r'[^\w]+', ' ', text(row.get('key', repeat)).casefold()).strip()
    if not key:
        raise ValueError("Missing grouping key")
    return key, repeat, task, agent, solution, status

def group(sources, observations=None):
    groups = {}
    for file in sources:
        data = json.loads(file.read_text())
        for index,row in enumerate(data if isinstance(data,list) else [data],1):
            try:
                key, repeat, task, agent, solution, status = observation(row, file.parent.name)
            except ValueError as exc:
                raise ValueError(f"{exc} in {file.name}") from exc
            if observations is not None:
                name=file.resolve()
                central=ROOT/'private/automation-reports' in name.parents
                rel=name.relative_to(ROOT).as_posix() if name.is_relative_to(ROOT) else file.name
                observations.append(dict(task=task,agent=agent,source='ledger' if central else 'supplement',
                                         origin=f'{rel}@{index}',inferred='agent' not in row,
                                         key=key,repeat=repeat,solution=solution,status=status))
            item = groups.setdefault(key,dict(repeat=repeat, tasks=set(), solutions={}))
            item['tasks'].add(f'{task} ({agent})')
            old = item['solutions'].get(solution)
            if old != 'implemented':
                item['solutions'][solution] = status
    return groups

def render(tree, sources, observations=None):
    groups = group(sources, observations)
    yield '# Automation report · ' + tree
    if not groups:
        yield '\nNo new automation opportunities recorded.'
    for key, item in sorted(groups.items()):
        yield '\n## ' + item['repeat']
        yield '\n' + ', '.join(sorted(item['tasks'])) + '\n'
        for solution,status in sorted(item['solutions'].items()):
            yield f'- **{status.title()}** — {solution}'

def main():
    sys.path.insert(0,str(ROOT/'tools'))
    os.umask(0o077)
    ap=argparse.ArgumentParser(description=__doc__, epilog=
        "Cross-tree review: python3 -B tools/automation_checks/recent.py --help")
    ap.add_argument('tree',type=slug)
    commands=ap.add_subparsers(dest='cmd',required=True)
    for action in ('begin', 'finish'):
        marker=commands.add_parser(action)
        marker.add_argument('--agent',type=slug,required=True)
    note=commands.add_parser('note')
    for field in ('task','agent','repeat','solution'):
        note.add_argument('--'+field,required=True,type=text)
    note.add_argument('--key',type=text)
    note.add_argument('--status',choices=['implemented','proposed'],default='proposed')
    report=commands.add_parser('report')
    report.add_argument('--agent',type=slug,help="Close this contributor's own counter interval")
    report.add_argument('--brief',action='store_true',help='Print only counts, exceptions and evidence paths')
    report.add_argument('--notes-only',action='store_true',help='Read an earlier report without executing checks')
    report.add_argument('--plan',action='append',default=[],help='Additional explicit ID:N:M:design/path.md schedule')
    report.add_argument('--also',nargs='+',action='extend',default=[],help='Also cover public sources changed before begin')
    report.add_argument('--incident',action='append',default=[],help='Add a diagnostic hint (input, arrival, combat, save, sync, resume)')
    report.add_argument('--include',type=Path,nargs='+',default=[],
                        help='Branch files or a tree directory containing automation.json files')
    args=ap.parse_args()
    folder=ROOT/'private'/'automation-reports'/args.tree
    if args.cmd=='note':
        record(folder,{k:v for k,v in vars(args).items() if k not in ('tree','cmd') and v is not None})
    elif args.cmd in ('begin','finish'):
        from automation_checks import scope
        if args.cmd=='begin':
            size, status=scope.begin(ROOT,args.tree,args.agent)
            print(f'Batch baseline · {size} public files · counters {status}')
        else:
            run,_=scope.locations(ROOT,args.tree)
            print('Counters · '+scope.mark(run,'finish',args.agent))
    else:
        sources=sorted(folder.glob('*.json'))
        for path in args.include:
            if path.is_dir():
                sources.extend(sorted(path.rglob('automation.json')))
            else:
                sources.append(path)
        observations=[]
        notes='\n'.join(render(args.tree, sorted({p.absolute() for p in sources}), observations))
        if not args.brief:
            print(notes, flush=True)
        if args.notes_only:
            if args.brief or args.agent or args.plan or args.also or args.incident:
                ap.error('--notes-only cannot close counters or run checks')
            return
        from automation_checks import run
        result,path=run.run_batch(ROOT,args.tree,observations,agent=args.agent,
                                  plans=args.plan,also=args.also,includes=args.include,incidents=args.incident)
        print('\n'+'\n'.join(run.lines(result,path)))
        if result['failed'] or result['incomplete']:
            raise SystemExit(1 if result['failed'] else 75)

if __name__=='__main__':
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError, argparse.ArgumentTypeError) as exc:
        raise SystemExit(f'Automation incomplete · {exc}') from None
