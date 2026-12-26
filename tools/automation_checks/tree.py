#!/usr/bin/env python3
"""Check explicit Markdown SMART schedules, including dependencies across plans."""
import argparse
from collections import Counter
from graphlib import TopologicalSorter
import json
from pathlib import Path
import re

SMART = ['Specific', 'Measurable', 'Achievable', 'Relevant', 'Time-bound']
STATES = {'ready', 'planned', 'in_progress', 'blocked', 'awaiting_verification', 'complete'}


def records(text):
    """Support separate ID indexes and schedules with dependencies embedded in each row."""
    rows = {}
    header = None
    for line in text.splitlines():
        if not line.startswith('|') or not line.rstrip().endswith('|'):
            header = None
            continue
        cells = [v.strip() for v in re.split(r'(?<!\\)\|', line.strip()[1:-1])]
        if cells[0] == 'ID':
            header = cells
            if 'Specific' in cells:
                index = cells.index('Specific')
                if cells[index:index+5] != SMART:
                    raise ValueError('Incomplete or unordered SMART labels')
            continue
        if not header or re.fullmatch(r'[: -]+', cells[0]):
            continue
        key = cells[0]
        if len(cells) != len(header) or not all(cells) or len(set(header)) != len(header):
            raise ValueError(f'{key} malformed table row')
        fields = rows.setdefault(key, {})
        for name, value in zip(header[1:], cells[1:]):
            if name in fields:
                raise ValueError(f'{key} duplicate {name}')
            fields[name] = value
    return rows


def validate(plans):
    graph, state, sizes = {}, {}, {}
    for label, (n, m, text) in plans.items():
        rows = records(text)
        if n < 2 or m < 1 or 'root' not in rows:
            raise ValueError(f'{label} invalid dimensions or missing root')
        counts = Counter()
        for key, row in rows.items():
            name = f'{label}.{key}'
            parts = key.split('.') if key != 'root' else []
            d = len(parts)
            if d > m or any(not a.isdigit() or str(int(a)) != a or not 1 <= int(a) <= n for a in parts):
                raise ValueError(f'{name} unexpected node')
            parent = ('.'.join(parts[:-1]) or 'root') if d else '—'
            if row.get('Parent', parent) != parent or row.get('Depth', str(d)) != str(d):
                raise ValueError(f'{name} parent or depth')
            deps = row.get('Depends', row.get('Needs'))
            if deps is None:
                raise ValueError(f'{name} needs an explicit dependency column')
            refs = [] if deps in ('—', '–', '-') else re.split(r'[,\s]+', deps)
            graph[name] = {ref[1:] if ref.startswith('#') else f'{label}.{ref}' for ref in refs}
            state[name] = row.get('State', row.get('Status'))
            if state[name] not in STATES:
                raise ValueError(f'{name} unknown or missing state')
            if d < m:
                prefix = f'{label}.' + (key + '.' if d else '')
                children = {prefix + str(i) for i in range(1, n+1)}
                if not children <= graph[name] or not any(
                        field.lower().startswith(('integration', 'method', 'join', 'result')) for field in row):
                    raise ValueError(f'{name} missing child or integration method')
                counts['joins'] += 1
            else:
                if not all(row.get(field) for field in SMART):
                    raise ValueError(f'{name} incomplete SMART')
                counts['leaves'] += 1
        if counts['leaves'] != n ** m or counts['joins'] != (n ** m-1)//(n-1):
            raise ValueError(f'{label} incomplete expansion')
        sizes[label] = dict(counts)
    if not graph:
        raise ValueError('No plans')
    for name, dependencies in graph.items():
        missing = dependencies - graph.keys()
        if missing:
            raise ValueError(f'{name} missing prerequisites {sorted(missing)}')
        if state[name] == 'complete' and any(state[d] != 'complete' for d in dependencies):
            raise ValueError(f'{name} marked complete before prerequisites')
    order = list(TopologicalSorter({k: sorted(v) for k, v in graph.items()}).static_order())
    return dict(plans=sizes, nodes=len(graph), states=Counter(state.values()), order=order,
                boundary='Schedule structure only. No gameplay, quality or approval decision.')


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('plan', nargs='+', help='ID:N:M:path.md (e.g. 46:3:2:design/production/enemy-health46.md)')
    entries = {}
    try:
        for spec in ap.parse_args().plan:
            tag, n, m, source = spec.split(':', 3)
            if not re.fullmatch('[A-Za-z0-9_-]+', tag) or tag in entries:
                raise ValueError('Invalid or duplicate plan label')
            entries[tag] = (int(n), int(m), Path(source).read_text())
        print(json.dumps(validate(entries), indent=2))
    except (OSError, ValueError) as exc:
        ap.error(str(exc))


if __name__ == '__main__':
    main()
