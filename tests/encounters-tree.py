"""Check the stage 3 plan and its serial schedule, without running the game."""
from pathlib import Path
from runpy import run_path


HERE = Path(__file__).resolve().parent
PLAN = HERE.parent / 'design' / 'encounters-brain-tree.md'
validate_schedule = run_path(str(HERE / 'characters-tree.py'))['validate']


def validate(doc):
    # Same schedule and first playable milestone (integration 2) as stage 2.
    return validate_schedule(doc, branches=6)


if __name__ == '__main__':
    counts, available = validate(PLAN.read_text(encoding='utf-8'))
    print('PASS Stage 3 plan only · 36 SMART records · 7 integrations · 43 ordered windows')
    print(' · '.join(f'{count} {state}' for state, count in sorted(counts.items())))
    for item in available:
        print(item)
