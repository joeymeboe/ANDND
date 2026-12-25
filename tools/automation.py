#!/usr/bin/env python3
"""Collect short, task-bound automation observations across concurrent agents."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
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

def group(sources):
    groups = {}
    for file in sources:
        data = json.loads(file.read_text())
        for row in data if isinstance(data,list) else [data]:
            task = text(row['task'])
            agent = text(row.get('agent', file.parent.name))
            status = row['status']
            if status not in ('implemented','proposed'):
                raise ValueError("Invalid status in " + file.name)
            repeat, solution = text(row['repeat']), text(row['solution'])
            key = re.sub(r'[^\w]+',' ',text(row.get('key', repeat)).casefold()).strip()
            if not key:
                raise ValueError("Missing grouping key")
            item = groups.setdefault(key,dict(repeat=repeat, tasks=set(), solutions={}))
            item['tasks'].add(f'{task} ({agent})')
            old = item['solutions'].get(solution)
            if old != 'implemented':
                item['solutions'][solution] = status
    return groups

def render(tree, sources):
    groups = group(sources)
    yield '# Automation report · ' + tree
    if not groups:
        yield '\nNo new automation opportunities recorded.'
    for key, item in sorted(groups.items()):
        yield '\n## ' + item['repeat']
        yield '\n' + ', '.join(sorted(item['tasks'])) + '\n'
        for solution,status in sorted(item['solutions'].items()):
            yield f'- **{status.title()}** — {solution}'

def main():
    os.umask(0o077)
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('tree',type=slug)
    commands=ap.add_subparsers(dest='cmd',required=True)
    note=commands.add_parser('note')
    for field in ('task','agent','repeat','solution'):
        note.add_argument('--'+field,required=True,type=text)
    note.add_argument('--key',type=text)
    note.add_argument('--status',choices=['implemented','proposed'],default='proposed')
    report=commands.add_parser('report')
    report.add_argument('--include',type=Path,nargs='+',default=[],
                        help='Branch files or a tree directory containing automation.json files')
    args=ap.parse_args()
    folder=ROOT/'private'/'automation-reports'/args.tree
    if args.cmd=='note':
        record(folder,{k:v for k,v in vars(args).items() if k not in ('tree','cmd') and v is not None})
    else:
        sources=sorted(folder.glob('*.json'))
        for path in args.include:
            if path.is_dir():
                sources.extend(sorted(path.rglob('automation.json')))
            else:
                sources.append(path)
        print('\n'.join(render(args.tree, sources)))

if __name__=='__main__':
    main()
