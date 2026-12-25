"""Re-run the archived continuity controls on the reviewed writer revision.
No publisher, disk checkpoints, input excerpts or changes to historical pins.
"""
from collections import Counter
from hashlib import sha256
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sys
import traceback

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'campaign/production-source'), str(ROOT)]
import seam_review_cases as old
import connection_obligations as ledger
from atlas import require

WRITERS = {
    'game/area.js': '289a0338d474aa2e87e429feb3ed6f34800c374c709c8ccce154ce35b3e2ed3a',
    'game/area-play.js': '8ebdcc22ea7887cac401e6a0e31e4ae16708cd934886162ffb85cacbf87d0e90',
    'game/area-store.js': '1f18a1a21ef1a1a6ab3e4a9f938ca89378d9efe942dcda237637dcc8d61d5555',
}


def verify_inputs(baseline):
    require(WRITERS.keys() <= baseline.keys())
    for name, digest in (baseline | WRITERS).items():
        path = ROOT / name
        require(path.resolve() == path and path.is_relative_to(ROOT))
        require(sha256(path.read_bytes()).hexdigest() == digest)


def compare():
    def read(pin):
        return old.pinned(old.BASE / ('connection-' + pin + '.json'), pin)
    index, archive = read(old.MATRIX), read(old.COVERAGE)
    require(archive['basis'] == old.MATRIX and archive['revision'] == index['revision'])
    require(index['authority'] == archive['authority'] == 'authoring-only')
    require(archive['permissions'] == index['permissions'] == [])
    verify_inputs(archive['inputs'])
    require(ledger.seal(ledger.compile_index()) == old.MATRIX)

    # Import only the original test's read-only runners, never verify(),
    # which republishes the author's source and coverage records.
    spec = spec_from_file_location('archive_reader', ROOT / 'tests/production-source/connection_obligations.py')
    runner = module_from_spec(spec)
    spec.loader.exec_module(runner)
    rows = index['rows']
    observed = []
    for key, row in rows.items():
        require(ledger.seal([row['kind'], row['key']]) == key)
        if row['kind'] == 'clause':
            marker, state = row['key']
            result = row['expect']
            require(runner.compare_pair(marker, result['when'], state) == result['claim'])
            observed.append(key)
    observed.extend(runner.quest_controls(index, ledger.load(ledger.ROUTES, index['revision'])))
    actual = runner.run_node(index)
    verify_inputs(archive['inputs'])
    require(actual['stats'] == archive['family'])
    require(actual['proof'] == archive['proof'])
    require(ledger.seal(actual['expected']) == archive['continuations'])

    ordered = sorted(rows)
    for n in actual['observed']:
        require(type(n) is int and 0 <= n < len(ordered))
        observed.append(ordered[n])
    receipts = [(k, rows[k]['expect']) for k in observed]
    totals = ledger.reconcile(index, receipts)
    status = {k: ledger.disposition(rows[k], event) for k, event in receipts}
    for k, row in rows.items():
        if k not in status:
            status[k] = 'unresolved' if row['gap'] else 'unvisited'
    require(status == archive['observations'] and totals == archive['counts'])
    require(Counter(status.values()) == Counter(totals))
    print('PASS', old.MATRIX, 're-compiled obligations')
    for name, digest in WRITERS.items():
        print('Writer', name, digest)
    print('PASS', old.COVERAGE, 'matched observations, projection proofs and continuation digest')
    print('PASS', actual['stats']['restored'], 'cold reopens and stale follow-ups,',
          actual['stats']['arrivals'], 'arrivals,', actual['stats']['merges'], 'merges.')
    print('Rehearsal', len(rows), 'obligations', totals)
    return index, status


if __name__ == '__main__':
    try:
        require(__debug__)
        compare()
    except Exception as err:
        print('HALT', type(err).__name__, [(x.name, x.lineno) for x in traceback.extract_tb(err.__traceback__)])
        raise SystemExit(1)
