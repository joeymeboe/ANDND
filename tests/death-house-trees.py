"""Read the Death House plans. No game, device, provider or save operations."""
from collections import Counter
from graphlib import TopologicalSorter
from pathlib import Path
import re
from runpy import run_path

production = run_path(str(Path(__file__).with_name('production-trees.py')))
check = production['check']
folder = production['PLANS'] / 'death-house'
trees = dict(C='creator', H='house', P='progression', M='minimap')
index = (folder / 'README.md').read_text()
production['links'](folder / 'README.md', index)

needs, owners, hours, states, outcomes = {}, {}, {}, {}, {}
for code, name in trees.items():
    path = folder / (name + '.md')
    doc = path.read_text()
    production['links'](path, doc)
    production['validate'](doc, branches=3)
    parts = re.split(r'^#{2,3} (root|[0-9.]+) · .*?\n', doc, flags=re.M)
    records = dict(zip(parts[1::2], parts[2::2]))
    for row in re.findall(r'^\| (?:root|[0-9.]+) \|.*$', doc, re.M):
        key, _, depth, title, deps, _, cost, state, evidence = [
            cell.strip() for cell in row.strip('|').split('|')]
        node = f'{code}.{key}'
        needs[node] = set() if deps == '—' else {f'{code}.{k}' for k in deps.split()}
        pattern = r'^(?:- \*\*Achievable\*\*|\*\*Integration\*\*) — Chat ([123])\b'
        owner = re.search(pattern, records[key], re.M)
        check(owner, f'{node} needs a single owner on Achievable or Integration')
        owners[node] = owner[1]
        hours[node] = tuple(map(int, cost.split('–')))
        states[node], outcomes[node] = state, title
        check(state != 'complete' or '](' in evidence, f'{node} needs linked evidence')

edges = re.findall(r'^\| ([CHPM]\.[\d.root]+) \| ([CHPM]\.[\d.root]+) \|', index, re.M)
check(len(set(edges)) == len(edges) == 11, 'Check cross-tree handoffs against revision 1')
for producer, consumer in edges:
    check(producer in needs and consumer in needs and producer[0] != consumer[0],
          f'Unknown or redundant handoff {producer} to {consumer}')
    needs[consumer].add(producer)
for node, deps in needs.items():
    if any(states[d] != 'complete' for d in deps):
        check(states[node] in ('planned', 'blocked'), f'{node} missing inputs {deps}')

# Queue links are just a proof of feasible serial use of each owner's time.
# They are not hard dependencies when choosing alternative work.
schedule = {node: deps.copy() for node, deps in needs.items()}
assigned = []
queues = re.findall(r'^\| ([123]) \| ([CHPM]\.[^|]+?) \| (\d+–\d+) \|$', index, re.M)
check(Counter(r[0] for r in queues) == Counter('123'), 'Expected three queues')
for owner, words, estimate in queues:
    tasks = words.split()
    assigned.extend(tasks)
    for node in tasks:
        check(owners.get(node) == owner, f'{node} assigned to wrong chat')
    for before, after in zip(tasks, tasks[1:]):
        schedule[after].add(before)
    totals = '–'.join(str(sum(n)) for n in zip(*(hours[node] for node in tasks)))
    check(totals == estimate, f'Chat {owner} expected {totals} hours')
check(Counter(assigned) == Counter(needs.keys()), 'Each node needs exactly one queue slot')
check(len(tuple(TopologicalSorter(schedule).static_order())) == 52, 'Invalid planned order')
print('PASS 4 trees, 36 SMART tasks, 16 integrations, 11 cross-tree handoffs, 3 acyclic queues')
print('Plan only. Chat activation and physical results are separate.', dict(Counter(states.values())))
for owner, words, _ in queues:
    for node in words.split():
        if states[node] in ('planned', 'ready') and all(states[k] == 'complete' for k in needs[node]):
            print(f'Chat {owner} · {node} · {outcomes[node]}')
