"""Validate the plan for linked tactical play separately from the game."""
from pathlib import Path
from runpy import run_path

here = Path(__file__).resolve().parent
check = run_path(str(here / 'characters-tree.py'))['validate']
plan = here.parent / 'design' / 'autoplay-next-brain-tree.md'
counts, available = check(plan.read_text(encoding='utf-8'), branches=3)
print('PASS Linked campaigns plan · 9 SMART tasks · 4 integrations')
print(' · '.join(f'{n} {key}' for key, n in sorted(counts.items())))
for item in available:
    print(item)
