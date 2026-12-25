"""Check the spell plan and its execution order offline. Never run the game."""
from collections import Counter
from pathlib import Path
import argparse
import re


ROOT = Path(__file__).resolve().parents[1]
PLAN = ROOT / 'design/production/spells.md'
HEADER = 'ID Parent Depth Outcome Needs Window Hours Status Evidence'.split()
SMART = 'Specific Measurable Achievable Relevant Time-bound Execution'.split()
INTEGRATION = 'Method Acceptance Responsibility'.split()
STATES = 'planned ready in_progress blocked awaiting_verification complete'.split()
NOTES = {'1': 'spells-integration.md', '2': 'spells-world.md',
         '3': 'spells-dm.md', '4': 'spells-handoff.md'}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def chat_view(doc, chat, titles, states, prerequisites):
    """Show shared planning notes and dependency readiness. Never edit or dispatch."""
    table = doc.split('\n### Ownership\n', 1)[1].split('\n### ', 1)[0]
    owners = {}
    for writer, tasks in re.findall(r'^\| ([1-4]) \| [^|]+ \| ([^|]+) \|$', table, re.M):
        for task in tasks.split():
            check(task not in owners, f'{task} has multiple owners')
            owners[task] = writer
    check(owners.keys() == titles.keys() and set(owners.values()) == NOTES.keys(),
          'Check the four-chat assignment table')
    print(f'Chat {chat} · {NOTES[chat]} · planning view only')
    for writer, name in NOTES.items():
        for line in (PLAN.parent / name).read_text(encoding='utf-8').splitlines():
            if not line.startswith('- [ ] To '):
                continue
            fields = line.removeprefix('- [ ] To ').split(' · ', 2)
            to = {n.strip() for n in fields[0].split(',')}
            check(len(fields) == 3 and fields[1] in owners and fields[2].strip()
                  and to <= NOTES.keys() and writer not in to, f'Invalid handoff in {name}: {line}')
            if chat == writer or chat in to:
                print(f'{writer} → {fields[0]} · {fields[1]} · {fields[2]}')
    eligible = [k for k, state in states.items() if owners[k] == chat
                and state in ('planned', 'ready', 'in_progress')
                and all(states[d] == 'complete' for d in prerequisites[k])]
    for key in eligible:
        print(f'Prerequisites met · {key} · {titles[key]}')
    if not eligible:
        print('No independent row to close. Check the preparation and review work in the plan.')


def validate(doc, chat=None):
    check(doc.count('\n## Schedule\n') == doc.count('\n## Work records\n') == 1,
          'Expected one schedule and one work record section')
    before, records = doc.split('\n## Work records\n')
    schedule = before.split('\n## Schedule\n', 1)[1].split('\n## ', 1)[0]
    rows = [[cell.strip() for cell in line[1:-1].split('|')]
            for line in schedule.splitlines() if line.startswith('|') and line.endswith('|')]
    check(len(rows) == 75 and rows[0] == HEADER and len(rows[1]) == 9 and
          all(re.fullmatch(r':?-+:?', c) for c in rows[1]), 'Check table header and 73 nodes')
    branches = [str(i) for i in range(1, 9)]
    children = {'root': branches}
    children.update({i: [f'{i}.{j}' for j in branches] for i in branches})
    parents = {child: i for i, group in children.items() for child in group}
    parents['root'] = '—'
    titles, states, hours, windows, prerequisites = {}, {}, {}, {}, {}
    for n, row in enumerate(rows[2:], 1):
        check(len(row) == len(HEADER), f'W{n} needs nine cells')
        key, parent, depth, title, needs, window, cost, state, evidence = row
        check(key in parents and key not in states, f'W{n} duplicate or unknown ID {key}')
        expected = '0' if key == 'root' else '1' if key in children else '2'
        check(parent == parents[key] and depth == expected, f'{key} parent or depth')
        check(title and window == f'W{n}' and state in STATES, f'{key} outcome, window or status')
        deps = [] if needs == '—' else needs.split()
        check(needs and len(set(deps)) == len(deps) and set(children.get(key, [])) <= set(deps),
              f'{key} missing children, empty Needs or duplicate dependencies')
        # Every edge must point to an earlier row, ruling out cycles as well.
        check(set(deps) <= states.keys(), f'{key} unknown or late dependencies {set(deps) - states.keys()}')
        if any(states[d] != 'complete' for d in deps):
            check(state in ('planned', 'blocked'), f'{key} has unfinished prerequisites')
        check(re.fullmatch(r'[1-9]\d*–[1-9]\d*', cost), f'{key} expected hours like 2–4')
        hours[key] = tuple(map(int, cost.split('–')))
        check(hours[key][0] <= hours[key][1], f'{key} reversed bounds')
        if state == 'complete':
            links = re.findall(r'\]\(([^)#]+)(?:#[^)]*)?\)', evidence)
            check(links, f'{key} needs linked evidence')
            for link in links:
                file = (PLAN.parent / link).resolve()
                check(not Path(link).is_absolute() and file.is_relative_to(ROOT) and file.is_file(),
                      f'{key} missing local evidence {link}')
        titles[key], states[key] = title, state
        windows[key], prerequisites[key] = window, deps

    parts = re.split(r'^### (.+)$', records, flags=re.M)
    headings = {f'{key} · {title}': key for key, title in titles.items()}
    check(Counter(parts[1::2]) == Counter(headings.keys()), 'Missing, duplicate or mismatched work headings')
    for heading, body in zip(parts[1::2], parts[2::2]):
        key = headings[heading]
        labels = re.findall(r'^- \*\*([^*]+)\*\* — [^\s].*$', body, re.M)
        required = INTEGRATION if key in children else SMART
        check(labels == required, f'{key} needs nonempty fields in order: {required}')
        fields = dict(re.findall(r'^- \*\*([^*]+)\*\* — (.+)$', body, re.M))
        timing = fields['Responsibility' if key in children else 'Time-bound']
        span = '–'.join(map(str, hours[key]))
        check(f'{windows[key]} ({span} active hours, uncorrected)' in timing,
              f'{key} window or estimate differs from schedule')
        if key not in children:
            deps = prerequisites[key]
            expected = 'Requires ' + ', '.join(deps) + '.' if deps else 'No prerequisites.'
            check(fields['Achievable'].endswith(expected), f'{key} prerequisites differ from schedule')

    def total(keys):
        return '–'.join(str(sum(bound)) for bound in zip(*(hours[k] for k in keys)))

    print('PASS spell plan only · 64 SMART tasks · 9 integrations · 73 ordered nodes')
    print('Uncorrected active hours for one window per node · '
          f'tasks {total(hours.keys() - children.keys())} · integrations {total(children)} · '
          f'combined {total(hours)}. Repeated batches and elapsed time excluded.')
    print('States', dict(Counter(states.values())))
    if chat:
        chat_view(doc, chat, titles, states, prerequisites)
        return
    for key, state in states.items():
        if state == 'ready':
            print(f'Ready · {key} · {titles[key]}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chat', choices=NOTES, help='show handoffs and eligible work for one chat')
    validate(PLAN.read_text(encoding='utf-8'), parser.parse_args().chat)
