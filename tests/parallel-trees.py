"""Validate the six parallel projects and their follow-up 3×2 records without accessing private campaign material."""
from pathlib import Path
from runpy import run_path

here = Path(__file__).resolve().parent
validate = run_path(str(here / 'characters-tree.py'))['validate']
stems = ('campaign-engine', 'rules-expansion', 'campaign-conversion',
         'world3d', 'npc-agency', 'autoplay',
         'linked-campaign', 'rules-expansion-modifiers', 'campaign-conversion-batches',
         'lockhouse-geometry', 'npc-story', 'autoplay-next', 'campaign-conversion-variants')
total = 0
for stem in stems:
    plan = here.parent / 'design' / (stem + '-brain-tree.md')
    counts, ready = validate(plan.read_text(encoding='utf-8'), branches=3)
    total += counts['complete']
    print(stem, dict(counts))
    for task in ready:
        print('  Ready to work on', task)
n = len(stems)
print(f'PASS {n} schedules · {9*n} SMART tasks and {4*n} integrations · {total}/{13*n} marked complete')
print('Structure only. Run bash tests/independent.sh, node tests/parallel-pilots.cjs and the project-specific checks for behavior.')
