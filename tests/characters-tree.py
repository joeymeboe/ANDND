"""Check the stage 2 document and its schedule. This never runs game code."""
from pathlib import Path
import re
from runpy import run_path


HERE = Path(__file__).resolve().parent
PLAN = HERE.parent / 'design' / 'characters-brain-tree.md'
# The two-level plans share table, field labels and dependency conventions.
# The validator accepts document text, so it never reads the stage 1 record.
validate_structure = run_path(str(HERE / 'bell-tree.py'))['validate']


def require(ok, message):
    if not ok:
        raise ValueError(message)


def validate(doc, *, branches=5):
    # Includes exact membership, parent/depth, ordered SMART fields, prerequisite
    # and time agreement, complete integration inputs, status and acyclicity.
    counts, available = validate_structure(doc, branches=branches)
    schedule = doc.split('## Execution schedule\n', 1)[1].split('\n## ', 1)[0]
    rows = re.findall(r'^\| (?:root|[0-9.]+) \|.*$', schedule, re.M)
    windows = branches ** 2 + branches + 1
    require(len(rows) == windows, f'Expected all {windows} work windows in one schedule')
    costs, integrations = [], []
    sections = re.split(r'^#{2,3} (root|[0-9.]+) · .*?\n', doc, flags=re.M)
    records = dict(zip(sections[1::2], sections[2::2]))
    for index, line in enumerate(rows, 1):
        key, _, depth, _, dependencies, window, cost, _, _ = [
            value.strip() for value in line.strip('|').split('|')]
        require(window == f'W{index}', f'{key} out of order for one implementer')
        hours = tuple(map(int, cost.split('–')))
        costs.append(hours)
        body = records[key].strip()
        if depth == '2':
            fields = dict(re.findall(r'^- \*\*(.+?)\*\* — (.+)$', body, re.M))
            require(re.search(r'\b(record|save|capture|archive)\b',
                              fields['Measurable'], re.I),
                    f'{key} needs an evidence instruction')
            require(' using ' in fields['Achievable'], f'{key} needs resources')
            start = 'at implementation start' if dependencies == '—' else 'after prerequisites clear'
            require(start in fields['Time-bound'], f'{key} lacks a start condition')
        else:
            integrations.append(hours)
            inputs = ', '.join(dependencies.split())
            require(re.search(re.escape(f'Requires {inputs}.') + r'(?=\s|$)', body.splitlines()[0]),
                    f'{key} integration inputs differ from schedule')
            acceptance = re.search(r'^\*\*Acceptance\*\* — Pass when (.+)$', body, re.M)
            require(acceptance,
                    f'{key} lacks an integration acceptance check')
            require(re.search(r'\b(record|save|capture|archive|preserve|keep)\b',
                              acceptance.group(1), re.I),
                    f'{key} needs integration evidence instructions')
        if key == '2':
            first_playable = costs.copy()

    def estimate(items):
        low, high = (sum(values) for values in zip(*items))
        return f'**{low}–{high} hours**'

    require(f'active effort is {estimate(costs)}' in schedule, 'Update the stage estimate')
    require(f'including {estimate(integrations)}' in schedule, 'Update integration effort')
    require(f'accounts for {estimate(first_playable)}' in schedule, 'Update first playable effort')
    return counts, available


if __name__ == '__main__':
    counts, available = validate(PLAN.read_text(encoding='utf-8'))
    print('PASS Stage 2 plan only · 25 SMART records · 6 integrations · 31 ordered windows')
    print(' · '.join(f'{count} {state}' for state, count in sorted(counts.items())))
    for item in available:
        print(item)
