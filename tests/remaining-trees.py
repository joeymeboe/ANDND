"""Validate the roadmap and expose work whose local and upstream inputs pass.

This reads only the public design records. Reference links between future
specifications do not create a completion dependency.
"""
from collections import Counter
from pathlib import Path
import re
from runpy import run_path

here = Path(__file__).resolve().parent
design = here.parent / 'design'
plans = {
    5: 'campaign-loading',
    6: 'interactive-dm',
    7: 'first-area',
    8: 'full-campaign',
    9: 'release',
}
local = run_path(str(here / 'characters-tree.py'))['validate']
loader = run_path(str(here / 'campaign-loading-tree.py'))['validate']


def check(condition, message):
    if not condition:
        raise ValueError(message)


def verify():
    # Require an ordered stage gate in addition to validating every local edge.
    roots = {}
    totals = Counter()
    tasks = integrations = 0
    for stage, stem in plans.items():
        file = design / (stem + '-brain-tree.md')
        doc = file.read_text(encoding='utf8')
        n = 6 if stage == 5 else 4
        check(doc.startswith(f'# Stage {stage} · ') and f'Brain Tree {n}×2' in doc,
              f'{stem} has the wrong identity or shape')
        if stage == 5:
            counts, available = loader(doc)
            opened = True
        else:
            previous = stage - 1
            gate = re.findall(r'^\*\*Stage prerequisite\*\* — Stage (\d+) root$', doc, re.M)
            check(gate == [str(previous)], f'{stem} must consume the preceding root')
            opened = roots[previous] == 'complete'
            counts, available = local(doc, branches=n)
            check(opened or set(counts) <= {'planned', 'blocked'},
                  f'{stem} has work started before its stage gate')
            owners = re.findall(r'^\| R(\d+) · [^|]+ \| ([1-4])(?: and root)? \|', doc, re.M)
            check(owners == [(str(i), str(i)) for i in range(1, n+1)],
                  f'{stem} must trace each requirement to its owning branch')
        for link in re.findall(r'\]\(([^)#]+)', doc):
            if '://' not in link:
                check((design / link).is_file(), f'{file.name} missing reference {link}')
        root = next(line for line in doc.splitlines() if line.startswith('| root |'))
        roots[stage] = root.split('|')[-3].strip()
        totals.update(counts)
        tasks += n*n
        integrations += n+1
        print(f'PASS Stage {stage} · {n*n} SMART tasks · {n+1} integrations · ' +
              ', '.join(f'{count} {state}' for state, count in sorted(counts.items())))
        if opened:
            for item in available:
                print('  ', item)
            # Show the first outstanding dependency, including the recovery
            # condition, when the schedule has no ready tasks.
            if not available and counts.get('blocked'):
                blocked = next(row for row in doc.splitlines()
                               if row.startswith('| ') and '| blocked |' in row)
                fields = [field.strip() for field in blocked.strip('|').split('|')]
                print(f'   Blocked at {fields[0]} · {fields[3]}')
                print('  ', re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', fields[-1]))
        else:
            print(f'   Requires Stage {stage-1} root')
            if '## Independent work · ' in doc:
                print(f'   Separate exercises recorded in design/{file.name}')
    print(f'{tasks} tasks and {integrations} integrations across {sum(totals.values())} nodes')
    print('Plan checks only. Implementation and delivery require separate evidence.')


if __name__ == '__main__':
    verify()
