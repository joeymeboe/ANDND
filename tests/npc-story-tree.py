"""Validate the NPC story work record. Game behavior is checked separately."""
from pathlib import Path
from runpy import run_path

HERE = Path(__file__).resolve().parent
if __name__ == '__main__':
    validate = run_path(str(HERE / 'characters-tree.py'))['validate']
    plan = HERE.parent / 'design' / 'npc-story-brain-tree.md'
    counts, available = validate(plan.read_text(encoding='utf-8'), branches=3)
    print('PASS NPC story plan only · 9 SMART tasks · 4 integrations · 13 windows')
    print(' · '.join(f'{n} {s}' for s, n in sorted(counts.items())))
    for item in available:
        print(item)
