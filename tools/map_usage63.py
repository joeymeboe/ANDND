"""Refresh the offline workflow comparison using the original private counter reader."""
import importlib.util
import json
import os
from pathlib import Path
from unittest.mock import patch
from uuid import UUID

ROOT = Path(__file__).resolve().parents[1]
W = ROOT / 'private/mapmaking/autonomous63/workflow'
E = ROOT / 'evidence/production/autonomous63/workflow'
FIELDS = ('uncached_input', 'cached_input', 'output', 'calls', 'total')
EXPECTED = (145364, 14014763, 21285, 74)


def read(name, config, reader):
    try:
        if name in ('prior', 'coordinator'):
            if name == 'coordinator':
                reader.COORDINATOR = str(UUID(config['turn']))
            with patch.dict(os.environ, CODEX_THREAD_ID=str(UUID(config['thread']))):
                row = reader.measure('coordinator')
        else:
            row = reader.measure(name)
    except (AssertionError, OSError, ValueError, KeyError, TypeError) as error:
        return dict(status='unavailable', reason=type(error).__name__)
    row['status'] = ('partial' if row['discontinuities'] else
                     'complete' if row['completed'] else 'provisional')
    return row


def combine(*rows, subtract=False):
    if any(row['status'] == 'unavailable' for row in rows):
        return dict(status='unavailable')
    status = max((row['status'] for row in rows),
                 key=('complete', 'provisional', 'partial').index)
    return dict(status=status, **{
        key: sum((-1 if subtract and i else 1) * row[key]
                 for i, row in enumerate(rows)) for key in FIELDS
    })


def main():
    if Path.cwd().resolve() != ROOT:
        raise SystemExit('Run from project root')
    spec = importlib.util.spec_from_file_location('meter', W.parent / 'assisted/meter.py')
    reader = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(reader)
    reader.BASE = W
    try:
        config = json.loads((W / 'coordinator.json').read_text())
    except (OSError, ValueError):
        config = {}
    rows = {name: read(name, config, reader)
            for name in ('prior', 'coordinator', 'runner', 'meter', 'operator')}
    old = json.loads((E.parent / 'assisted/usage.json').read_text())
    baseline = [dict(old[name], status='complete' if old[name]['completed']
                     and not old[name]['discontinuities'] else 'partial')
                for name in reader.TEAM]
    rows['priorWorkers'] = combine(*baseline)
    matches = (rows['prior']['status'] == rows['priorWorkers']['status'] == 'complete'
               and tuple(rows['prior'][key] for key in FIELDS[:4]) == EXPECTED
               and all(rows['priorWorkers'][key] == old['workersCombined'][key]
                       for key in FIELDS))
    rows['priorTotal'] = combine(rows['prior'], rows['priorWorkers'])
    rows['development'] = combine(rows['runner'], rows['meter'])
    rows['workersCombined'] = combine(rows['development'], rows['operator'])
    rows['currentTotal'] = combine(rows['coordinator'], rows['workersCombined'])
    for key, new, previous in [('coordinatorDelta', 'coordinator', 'prior'),
                               ('totalDelta', 'currentTotal', 'priorTotal')]:
        rows[key] = (combine(rows[new], rows[previous], subtract=True)
                     if matches else dict(status='unavailable'))
    report = dict(baselineMatched=matches, **rows, offlineCommandProviderTokens=0,
                  scope='Operator includes prep and review. Development includes runner and meter. '
                        'Deltas are current minus prior. Provisional readings omit unfinished calls. '
                        'Partial counts exclude counter discontinuities.')
    E.mkdir(parents=True, exist_ok=True)
    (E / 'usage.json').write_text(json.dumps(report, indent=2) + '\n')
    print('baseline', matches, 'uncached cached output calls')
    for key in ('coordinator', 'development', 'operator', 'currentTotal', 'totalDelta'):
        row = rows[key]
        print(key, row['status'], *(row.get(k, '-') for k in FIELDS[:4]))


if __name__ == '__main__':
    main()
