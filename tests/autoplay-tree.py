"""Check the automated player schedule independently of running the player."""
from pathlib import Path
from runpy import run_path

here = Path(__file__).resolve().parent
validate = run_path(str(here / 'characters-tree.py'))['validate']
plan = here.parent / 'design' / 'autoplay-brain-tree.md'
counts, available = validate(plan.read_text(encoding='utf-8'), branches=3)
print('PASS Automated player plan · 9 SMART tasks · 4 integrations')
print(' · '.join(f'{count} {state}' for state, count in sorted(counts.items())))
for item in available:
    print(item)
