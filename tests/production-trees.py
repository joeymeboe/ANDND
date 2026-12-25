"""Check the 32 production records and the cross-chat completion order offline."""
from collections import Counter
from pathlib import Path
import re
import argparse
from runpy import run_path

ROOT = Path(__file__).resolve().parents[1]
PLANS = ROOT / 'design/production'
ALL = set(range(1, 33))
TEAMS = {
    'DM chat': {2, *range(8, 14), 15, 17, 19, *range(21, 25)},
    'World chat': {7, 14, 20, 26, 27, 29},
    'Game chat': {1, 3, 4, 5, 6, 16, 18, 25, 28, 30, 31, 32},
}
validate = run_path(str(ROOT / 'tests/characters-tree.py'))['validate']


def check(ok, message):
    if not ok:
        raise ValueError(message)


def links(path, text):
    for target in re.findall(r'\]\(([^)]+)\)', text):
        if target.startswith(('https://', 'codex://', '#')):
            continue
        file = (path.parent / target.split('#')[0]).resolve()
        check(file.is_relative_to(ROOT) and file.is_file(), f'{path.name} missing link {target}')


def classify(state, pending):
    """Separate recorded holds from work that only waits on a predecessor."""
    if state == 'complete':
        return 'done'
    if state == 'blocked':
        return 'blocked'
    if state == 'awaiting_verification':
        return 'verification'
    if pending:
        return 'waiting'
    return 'eligible'


def backlog(items, by_item, gates, completed):
    counts = Counter()
    for i in items:
        tasks = by_item[i][3]
        for node, (_, deps, _, state) in tasks.items():
            pending = any(tasks[d][3] != 'complete' for d in deps)
            if node == 'root':
                pending |= any(d not in completed for d in gates[i])
            group = classify(state, pending)
            counts[group] += 1
            if group == 'blocked' and pending:
                counts['blocked_with_dependencies'] += 1
    remaining = sum(counts[k] for k in ('eligible','waiting','blocked','verification'))
    check(remaining + counts['done'] == 13 * len(items), 'Missing or duplicated work')
    return (f"{remaining} open · {counts['eligible']} eligible by schedule · "
            f"{counts['waiting']} waiting on predecessors · {counts['blocked']} marked blocked "
            f"({counts['blocked_with_dependencies']} also waiting) · {counts['verification']} awaiting verification")


def verify(next_owner=None):
    index = PLANS / 'README.md'
    contents = index.read_text()
    links(index, contents)
    check('design/production/README.md' in (ROOT / 'ROADMAP.md').read_text(), 'Missing roadmap link')
    check({p.name for p in PLANS.glob('[0-9]*.md')} == {f'{n:02}.md' for n in ALL},
          'Unexpected set of numbered plans')
    schedule = re.findall(r'^\x60((?:\d\d ){31}\d\d)\x60$', contents, re.M)
    check(len(schedule) == 1, 'Expected one acceptance order')
    order = list(map(int, schedule[0].split()))
    check(set(order) == ALL, 'Order must contain every item exactly once')
    gates, completed = {}, set()
    check(Counter(i for team in TEAMS.values() for i in team) == Counter(ALL),
          'Assign each project to exactly one developer')
    costs = {owner: Counter() for owner in TEAMS}
    totals, owners = Counter(), Counter()
    by_item = {}
    sections = re.split(r'^## Phase (\d) · ', contents, flags=re.M)
    check(sections[1::2] == list('12345'), 'Phases out of order')
    for section, phase in zip(sections[2::2], range(1, 6)):
        rows = re.findall(r'^\| \[(\d\d) · ([^\]]+)\]\((\d\d)\.md\) \| ([^|]+) \| ([\d —]+) \| (.+?) \|$', section, re.M)
        for id_, label, filename, owner, needs, handoff in rows:
            i = int(id_)
            check(i in ALL and i not in gates and id_ == filename, f'Unexpected or duplicate item {id_}')
            expected_phase = 1 if i == 32 else 1 + sum(i > last for last in (7, 13, 18, 25))
            check(phase == expected_phase, f'Wrong phase for {id_}')
            check(i in TEAMS.get(owner, ()), f'Wrong owner for {id_}')
            owners[owner] += 1
            deps = [] if needs == '—' else list(map(int, needs.split()))
            check(len(set(deps)) == len(deps) and set(deps) <= set(order[:order.index(i)]),
                  f'{id_} has a duplicate, missing, circular or out-of-order prerequisite')
            gates[i] = deps
            path = PLANS / f'{id_}.md'
            doc = path.read_text()
            check(doc.startswith(f'# {id_} · {label}\n'), f'Mismatched title for {id_}')
            intro = doc.split('## Execution schedule')[0]
            check(owner in intro.splitlines()[2] and f'Phase {phase}' in intro and '3×2' in intro and
                  '](README.md)' in intro, f'{id_} missing identity or backlink')
            links(path, doc)
            try:
                counts, _ = validate(doc, branches=3)
            except ValueError as exc:
                raise ValueError(f'{id_} · {exc}') from exc
            totals.update(counts)
            tasks = {}
            by_item[i] = (owner, label, counts, tasks)
            for line in re.findall(r'^\| (?:root|[0-9.]+) \|.*$', doc, re.M):
                node, _, depth, outcome, prereqs, window, effort, status, evidence = [v.strip() for v in line.strip('|').split('|')]
                tasks[node] = (outcome, [] if prereqs == '—' else prereqs.split(), window, status)
                low, high = map(int, effort.split('–'))
                costs[owner].update(low=low, high=high)
                if depth != '2':
                    costs[owner].update(integration_low=low, integration_high=high)
                if status == 'complete':
                    check('](' in evidence, f'{id_}.{node} needs linked evidence')
                    if node == 'root':
                        completed.add(i)
    check(gates.keys() == ALL and owners == {k: len(v) for k, v in TEAMS.items()}, 'Missing handoff or owner')
    for i in completed:
        check(set(gates[i]) <= completed, f'{i:02} accepted before its prerequisites')
    for owner, c in costs.items():
        line = (f"| {owner} | {owners[owner]} | {c['low']}–{c['high']} | "
                f"{c['integration_low']}–{c['integration_high']} |")
        check(line in contents, f'Update estimates for {owner}')
    check(sum(totals.values()) == 416, 'Missing production records')
    print('PASS 32 linked Brain Trees · 288 SMART tasks · 128 integrations · 416 records')
    print('PASS ' + ' · '.join(f'{k} {owners[k]}' for k in TEAMS) + ' · acyclic handoffs')
    print(' · '.join(f'{n} {s}' for s, n in sorted(totals.items())))
    print('Plan and evidence references only. No campaign, provider or device accessed.')
    if not next_owner:
        return
    print(backlog(order, by_item, gates, completed))
    print('Eligibility covers recorded prerequisites only. Check the evidence for partial holds.')
    for owner in TEAMS:
        if next_owner not in ('all', 'both', owner.split()[0].lower()):
            continue
        items = [i for i in order if by_item[i][0] == owner]
        done = sum(by_item[i][2]['complete'] for i in items)
        print(f'\n{owner} · {done}/{13*len(items)} checks · {len(completed.intersection(items))}/{len(items)} accepted items')
        print(backlog(items, by_item, gates, completed))
        for i in items:
            _, title, counts, tasks = by_item[i]
            print(f'{i:02} · {title} · {counts["complete"]}/13')
            for node, (label, deps, window, state) in tasks.items():
                if state == 'complete' or any(tasks[d][3] != 'complete' for d in deps):
                    continue
                missing = [f'{d:02}' for d in gates[i] if d not in completed] if node == 'root' else []
                suffix = ' · awaits ' + ', '.join(missing) if missing else ''
                print(f'  {window} · {node} · {state} · {label}{suffix}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--next', choices=['game','world','dm','all','both'],
                        help='List work by owner. The earlier "both" option now includes all three teams.')
    verify(parser.parse_args().next)
