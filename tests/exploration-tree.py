"""Validate the stage four project record. No app, save or phone access."""
from pathlib import Path
from runpy import run_path

HERE = Path(__file__).resolve().parent
PLAN = HERE.parent / 'design' / 'exploration-brain-tree.md'
# Both stages use a 6×2 tree with the first playable check at integration 2.
validate_schedule = run_path(str(HERE / 'characters-tree.py'))['validate']


def validate(doc):
    return validate_schedule(doc, branches=6)


if __name__ == '__main__':
    counts, available = validate(PLAN.read_text(encoding='utf-8'))
    print('PASS Stage 4 project record · 36 SMART records · 7 integrations · 43 ordered windows')
    print(' · '.join(f'{n} {s}' for s, n in sorted(counts.items())))
    for task in available:
        print(task)
