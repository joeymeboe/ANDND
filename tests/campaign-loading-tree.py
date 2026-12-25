"""Validate the stage 5 planning record. Does not open any campaign or play."""
from pathlib import Path
from runpy import run_path
import re


HERE = Path(__file__).resolve().parent
PLAN = HERE.parent / 'design' / 'campaign-loading-brain-tree.md'
validate_schedule = run_path(str(HERE / 'characters-tree.py'))['validate']


def validate(doc):
    # Reuse the 2-level validator, including each SMART field, parent checks,
    # first playable window, dependency order, status and effort arithmetic.
    counts, available = validate_schedule(doc, branches=6)
    rows = re.findall(r'^\| R(\d+) \| (.+?) \| (.+?) \| ((?:[1-6]|root)(?:, (?:[1-6]|root))*) \|$', doc, re.M)
    if [r[0] for r in rows] != list('123456'):
        raise ValueError('Expected one acceptance row per Stage 5 requirement')
    owners = {k for r in rows for k in r[3].split(', ')}
    if owners != {'1', '2', '3', '4', '5', '6', 'root'}:
        raise ValueError('Map each integration to a requirement')
    for link in re.findall(r'\]\(([^)#]+)\)', doc):
        if not link.startswith(('http://', 'https://')) and not (PLAN.parent / link).is_file():
            raise ValueError(f'Missing local reference {link}')
    return counts, available


if __name__ == '__main__':
    counts, available = validate(PLAN.read_text(encoding='utf-8'))
    print('PASS Stage 5 plan · 36 SMART tasks · 7 integrations · 43 ordered windows')
    print(' · '.join(f'{count} {state}' for state, count in sorted(counts.items())))
    for task in available:
        print(task)
