"""Check schedule, dependencies and local evidence links. Run Node for behavior."""
from pathlib import Path
from runpy import run_path
import re

here = Path(__file__).resolve().parent
plan = here.parent / 'design' / 'lockhouse-geometry-brain-tree.md'
doc = plan.read_text(encoding='utf-8')
counts, available = run_path(str(here / 'characters-tree.py'))['validate'](doc, branches=3)
for link in re.findall(r'\]\(([^)]+)\)', doc):
    if not (plan.parent / link).is_file():
        raise ValueError(f'Missing local reference {link}')
print('PASS The Floodgate geometry plan · 9 SMART tasks · 4 integrations · verified local links')
print(' · '.join(f'{n} {s}' for s, n in sorted(counts.items())))
for task in available:
    print(task)
