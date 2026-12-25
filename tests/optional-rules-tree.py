"""Check the optional rules plan and its backlog coverage without running the game."""
from pathlib import Path
import re
from runpy import run_path


def main():
    common = run_path(str(Path(__file__).with_name('production-trees.py')))
    check = common['check']
    path = common['PLANS'] / 'optional-rules.md'
    doc = path.read_text(encoding='utf-8')
    states, available = common['validate'](doc, branches=3)
    common['links'](path, doc)
    catalog = doc.split('## Rule catalog\n', 1)[1].split('\n## ', 1)[0]
    rows = re.findall(r'^\| #(\d+) \| ([^|]+) \| `(\w+)` \| (.+) \|$', catalog, re.M)
    keys = {key for _, _, key, _ in rows}
    expected = {13, 14, 15, 16, 17, 18, 19, 33, 34}
    check(len(keys) == len(rows) == len(expected), 'Check rule count and duplicate keys')
    check({int(item) for item, *_ in rows} == expected, 'Check menu coverage against the backlog')
    road = (common['ROOT'] / 'ROADMAP.md').read_text(encoding='utf-8')
    ids = {int(n) for n in re.findall(r'^- \[[ xX]\] \*\*(\d+) ·', road, re.M)}
    check(expected | {12} <= ids, 'Missing rule or menu in the roadmap')
    check('design/production/optional-rules.md' in road, 'Missing roadmap link')
    print('PASS plan only · 9 catalog entries · 9 SMART tasks · 4 integrations')
    print('States', dict(states))
    for item in available:
        print('Prerequisites clear by schedule', item)


if __name__ == '__main__':
    main()
