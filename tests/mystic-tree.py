"""Check the Mystic work record without running the game or touching a save."""
from pathlib import Path
import re
from runpy import run_path


shared = run_path(str(Path(__file__).with_name('production-trees.py')))
plan = shared['PLANS'] / 'mystic.md'
check = shared['check']


def validate(doc):
    states, available = shared['validate'](doc, branches=6)
    shared['links'](plan, doc)
    schedule = doc.split('## Execution schedule\n', 1)[1].split('\n## ', 1)[0]
    orders = {
        '2': ['Avatar', 'Awakened', 'Immortal', 'Nomad', 'Soul Knife', 'Wu Jen'],
        '3': ['Ascetic', 'Blade', 'Unbound', 'Exorcist', 'Faceless', 'Clairvoyant'],
    }
    seen = {branch: [] for branch in orders}
    rows = re.findall(r'^\| (?:root|[0-9.]+) \|.*$', schedule, re.M)
    for line in rows:
        key, parent, _, title, _, _, _, status, evidence = [
            value.strip() for value in line.strip('|').split('|')]
        if parent in seen:
            seen[parent].append(title.split(' — ', 1)[0])
        if status == 'complete':
            check(re.search(r'\]\((?!https?://|#)[^)]+\)', evidence),
                  f'{key} needs a local evidence link')
    for branch, names in orders.items():
        check(sorted(seen[branch]) == sorted(names), f'Check Order coverage in {branch}')
    return states, available


if __name__ == '__main__':
    states, available = validate(plan.read_text(encoding='utf-8'))
    print('PASS Mystic plan only · 12 Orders · 36 SMART tasks · 7 integrations · 43 windows')
    print('States', dict(states))
    for item in available:
        print(item)
