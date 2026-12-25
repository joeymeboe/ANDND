"""Check the Bell Lane work record. This checks the plan, not the game."""
from collections import Counter
from pathlib import Path
import re

PLAN = Path(__file__).resolve().parents[1] / 'design/bell-lane-brain-tree.md'
FIELDS = ['Specific', 'Measurable', 'Achievable', 'Relevant', 'Time-bound', 'Execution']
STATES = {'planned', 'ready', 'in_progress', 'blocked', 'awaiting_verification', 'complete'}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def validate(doc, *, branches=5):
    check(doc.count('## Execution schedule\n') == 1, 'Expected one execution schedule')
    index = doc.split('## Execution schedule\n', 1)[1].split('\n### ', 1)[0]
    rows = {}
    for row in re.findall(r'^\| (?:root|[0-9.]+) \|.*$', index, re.M):
        key, parent, depth, title, needs, window, cost, status, evidence = [
            value.strip() for value in row.strip('|').split('|')]
        check(key not in rows, f'{key} repeated')
        check(status in STATES, f'{key} unknown status')
        check(status not in ('complete', 'blocked') or evidence not in ('', '—'),
              f'{key} needs evidence or a blocker and resolution')
        check(re.fullmatch(r'W[1-9]\d*', window), f'{key} invalid work window')
        low, high = map(int, cost.split('–'))
        check(0 < low <= high, f'{key} invalid estimate')
        rows[key] = dict(parent=parent, depth=int(depth), title=title, status=status,
                         needs=[] if needs == '—' else needs.split(), cost=cost,
                         window=int(window[1:]))

    expected = {'root': ('—', 0)}
    for branch in range(1, branches + 1):
        expected[str(branch)] = ('root', 1)
        for leaf in range(1, branches + 1):
            expected[f'{branch}.{leaf}'] = (str(branch), 2)
    check(rows.keys() == expected.keys(), f'Schedule does not match the {branches}×2 tree')
    parts = re.split(r'^#{2,3} (root|[0-9.]+) · ', doc, flags=re.M)
    check(Counter(parts[1::2]) == Counter(expected.keys()), 'Missing or repeated records')
    records = dict(zip(parts[1::2], parts[2::2]))
    available = []
    for key, task in rows.items():
        check((task['parent'], task['depth']) == expected[key], f'{key} wrong parent or depth')
        needs = task['needs']
        check(len(set(needs)) == len(needs), f'{key} duplicate dependency')
        # A strict increase along every edge also excludes cycles.
        for dep in needs:
            check(dep in rows and rows[dep]['window'] < task['window'],
                  f'{key} has an unknown, late or circular prerequisite {dep}')
        eligible = all(rows[dep]['status'] == 'complete' for dep in needs)
        check(eligible or task['status'] in ('planned', 'blocked'), f'{key} has unmet prerequisites')
        if eligible and task['status'] in ('ready', 'planned', 'in_progress', 'awaiting_verification'):
            available.append(f"{key}  {task['title']} ({task['status']})")
        title, body = records[key].split('\n', 1)
        check(title == task['title'], f'{key} title differs from schedule')
        when = f"W{task['window']}"
        if task['depth'] == 2:
            fields = re.findall(r'^- \*\*(.+?)\*\* — (.+)$', body, re.M)
            check([label for label, _ in fields] == FIELDS and all(v.strip() for _, v in fields),
                  f'{key} missing or disordered SMART fields')
            prereqs = 'Requires ' + ', '.join(needs) + '.' if needs else 'No prerequisites.'
            check(re.search(re.escape(prereqs) + r'(?=\s|$)', fields[2][1]),
                  f'{key} inconsistent prerequisites')
            time = fields[4][1]
        else:
            children = {k for k, t in rows.items() if t['parent'] == key}
            check(children.issubset(needs), f'{key} missing an integration input')
            check(body.strip().startswith('**Integration**'), f'{key} missing integration plan')
            time = body.strip().splitlines()[0]
        check(re.search(rf'\b{when}\b', time) and
              re.search(rf"\b{task['cost']} active hours\b", time),
              f'{key} inconsistent time estimate')
    return Counter(t['status'] for t in rows.values()), available


if __name__ == '__main__':
    counts, available = validate(PLAN.read_text(encoding='utf-8'))
    print('PASS Bell Lane plan · 25 SMART tasks · 6 integrations · ordered dependencies')
    print(' · '.join(f'{n} {s}' for s, n in sorted(counts.items())))
    for item in available:
        print(item)
