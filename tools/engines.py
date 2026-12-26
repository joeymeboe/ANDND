#!/usr/bin/env python3
"""Read the ANDND engine inventory directly from current public sources."""
import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from automation_checks import scope
from engine_registry import registry


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    selection = ap.add_mutually_exclusive_group()
    selection.add_argument('id', nargs='?', help='engine ID for full details')
    selection.add_argument('--path', action='append', help='show impact of project-relative file(s)')
    ap.add_argument('--json', action='store_true', help='emit machine-readable results')
    modes = ap.add_mutually_exclusive_group()
    modes.add_argument('--check', action='store_true', help='fail if the published index is stale')
    modes.add_argument('--write', action='store_true', help='refresh the index outside a batch')
    args = ap.parse_args()
    files = scope.snapshot(ROOT)
    data = registry.build(ROOT, files)
    if args.id:
        item = next((r for r in data['engines'] if r['id'] == args.id), None)
        if not item:
            ap.error(f'unknown engine {args.id}')
    if args.check or args.write:
        content = registry.markdown(data).encode()
        if args.write and files != scope.snapshot(ROOT):
            raise ValueError('Sources changed during registry refresh')
        state = registry.write(ROOT, files, content, check=args.check)
        print(f"{registry.OUTPUT} · {state} · {len(data['engines'])} entries", file=sys.stderr)
        if not (args.id or args.path or args.json):
            return
    if args.path:
        paths = set()
        for value in args.path:
            path = Path(value.replace('\\','/'))
            if path.is_absolute() or '..' in path.parts or ':' in value or not path.parts:
                ap.error('--path needs a project-relative file name')
            paths.add(path.as_posix())
        impact = registry.affected(data, paths)
        if args.json:
            print(json.dumps(impact))
        else:
            print('Direct · ' + (', '.join(impact['direct']) or 'none'))
            print('Downstream · ' + (', '.join(impact['downstream']) or 'none'))
    elif args.json:
        print(json.dumps(item if args.id else data, indent=2, ensure_ascii=False))
    elif args.id:
        print(registry.title(item), '·', item['revision'][:10])
        print(item['capability'])
        print('Scope ·', item['limit'])
        print('Progress ·', registry.status(item), '·', item['progress']['source'] or item['catalog'])
        print('Plan coverage ·', item['coverage'], *item['plans'])
        print('Depends on ·', ', '.join(item['depends']) or '—')
        print('Used by ·', ', '.join(item['used_by']) or '—')
        print('Sources ·', ', '.join(item['sources']))
        for path, line in item['review'].items():
            print(f'Review a disabled path · {path} line {line}')
    else:
        for row in data['engines']:
            print(f"{row['id']:24} {row['revision'][:10]}  {registry.title(row)} · {registry.status(row)}")
        for candidate in data['candidates']:
            print('Review unassigned file ·', candidate)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError) as exc:
        raise SystemExit(f'Engine registry incomplete · {exc}') from None
