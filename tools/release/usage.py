"""Local release counter windows. Store only counters and opaque anchors."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import tempfile
from uuid import UUID

STORE = Path('private/release-pipeline/meter')
FIELDS = ('input_tokens', 'cached_input_tokens', 'output_tokens', 'total_tokens')
COLUMNS = ('uncached_input', 'cached_input', 'output', 'total', 'calls')


def validate(values):
    if not (all(type(v) is int and v >= 0 for v in values)
            and values[0] >= values[1] and values[0] + values[2] == values[3]):
        raise ValueError
    return values


def counters(info, key):
    return validate([info[key][k] for k in FIELDS])


def digest(data):
    return hashlib.sha256(data).hexdigest()


def sample(thread, start=None, capture=False):
    sessions = Path(os.getenv('CODEX_HOME') or Path.home()/'.codex')/'sessions'
    paths = list(sessions.glob(f'*/*/*/*-{thread}.jsonl'))
    if len(paths) != 1:
        return dict(error='missing or ambiguous session')
    anchor = start
    previous = None
    calls = 0
    with paths[0].open('rb') as stream:
        if start:
            stream.seek(start['offset'])
            if digest(stream.readline()) != start['anchor']:
                return dict(error='counter anchor missing')
            previous = start['tokens']
        while True:
            offset = stream.tell()
            line = stream.readline()
            if not line:
                break
            if not line.endswith(b'\n'):
                return dict(error='incomplete session record')
            if b'"token_count"' not in line:
                continue
            event = json.loads(line)
            if event.get('type') != 'event_msg' or event['payload'].get('type') != 'token_count':
                continue
            info = event['payload'].get('info')
            if not info:
                if start:
                    return dict(error='missing counter')
                previous = None
                continue
            current = counters(info, 'total_token_usage')
            if start and previous != current:
                delta = [a-b for a,b in zip(current, previous)]
                if min(delta) < 0:
                    return dict(error='counter reset')
                if delta != counters(info, 'last_token_usage') or not delta[3]:
                    return dict(error='counter gap')
                calls += 1
            if not start or (capture and previous != current):
                anchor = dict(offset=offset, anchor=digest(line), tokens=current)
            previous = current
    if not previous:
        return dict(error='missing counter')
    if not start:
        return anchor
    if calls:
        inputs, cached, output, total = [a-b for a,b in zip(previous, start['tokens'])]
        row = dict(zip(COLUMNS, (inputs-cached, cached, output, total, calls)))
    else:
        row = dict(error='unchanged counter')
    return dict(anchor=anchor, row=row) if capture else row


def boundary(thread, start=None, capture=False):
    if start and 'error' in start:
        return start
    if not thread:
        return dict(error='missing thread')
    try:
        return sample(thread, start, capture)
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return dict(error='unreadable session or malformed counters')


PUBLISH = ('publish-arm', 'publish-start', 'publish-finish', 'report')


def record_publish(record, action, thread, identity):
    # Separate from release-wide accounting. The first observation of each
    # boundary wins, even if a receipt must be reconciled in another thread.
    if action in record:
        return 'error' not in record[action]
    if any(later in record for later in PUBLISH[PUBLISH.index(action)+1:]):
        return False
    if action == 'publish-arm':
        record['identity'] = identity
        result = boundary(thread)
    else:
        prior = record.get(PUBLISH[PUBLISH.index(action)-1])
        if not prior:
            result = dict(error='missing prior publish boundary')
        elif 'error' in prior:
            result = prior
        elif not identity or identity != record.get('identity'):
            result = dict(error='different or missing publish thread')
        else:
            anchor = prior if action == 'publish-start' else prior['anchor']
            result = boundary(thread, anchor, capture=True)
    record[action] = result
    return 'error' not in result


def update(state, action):
    try:
        thread = str(UUID(os.environ.get('CODEX_THREAD_ID', '')))
    except ValueError:
        thread = None
    identity = digest(thread.encode()) if thread else None
    if action in PUBLISH:
        return record_publish(state, action, thread, identity)
    worker = action.startswith('worker-')
    if state.get('closed'):
        return action == 'finish' and 'error' not in state['coordinator']['result']
    if action == 'start':
        if not state:
            state.update(coordinator=dict(identity=identity, start=boundary(thread)), workers={})
        entry = state['coordinator']
        return entry['identity'] == identity and 'error' not in entry['start']
    if not state:
        return False
    entry = state['coordinator']
    if action == 'auto':
        # Count entries into ship independently of Codex counters. A whole
        # release can fit between two model events, including its receipt.
        state['ship_runs'] = state.get('ship_runs', 0) + 1
        return True
    if worker:
        if not identity or identity == entry['identity']:
            return False
        workers = state['workers']
        if identity not in workers:
            if action != 'worker-start':
                return False
            workers[identity] = dict(start=boundary(thread))
        entry = workers[identity]
        if action == 'worker-start':
            return 'error' not in entry['start'] and 'result' not in entry
    else:
        state['closed'] = True
        if identity != entry['identity']:
            entry['result'] = dict(error='different or missing coordinator thread')
            return False
    if 'result' not in entry:
        entry['result'] = boundary(thread, entry['start'])
    return 'error' not in entry['result']


def baseline(n):
    try:
        row = json.loads(Path(f'private/release{n}/usage.json').read_bytes())['release157']
        if row['completed'] is True and row['discontinuities'] == 0 and row['calls']:
            values = [row[k] for k in COLUMNS]
            values[0] += values[1]
            validate(values)
            if values[3] and row['uncached_input'] >= 0:
                return row
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return dict(error='missing or incomplete baseline')


def aggregate(state):
    if not state.get('closed'):
        return None
    entries = [state['coordinator'], *state['workers'].values()]
    rows = [entry.get('result') for entry in entries]
    if any(not row or 'error' in row for row in rows):
        return None
    return {k: sum(r[k] for r in rows) for k in COLUMNS}


def through_receipt(record):
    rows = []
    for action in ('publish-start', 'publish-finish'):
        part = record.get(action, {})
        row = part.get('row', part)
        if 'calls' in row:
            rows.append(row)
        elif row.get('error') != 'unchanged counter':
            return None
    if rows:
        return {k: sum(r[k] for r in rows) for k in COLUMNS}


def brief(n, state, publish):
    # Never take the follow-up boundary from inside the ship command.
    def counts(row):
        if not row:
            return 'unavailable'
        return '/'.join(f'{row[k]:,}' for k in COLUMNS[:3])

    runs = state.get('ship_runs', 'unavailable')
    print(f'0.{n} ship invocations {runs} · observed uncached/cached/output · '
          f'release {counts(aggregate(state))} · publish subset {counts(through_receipt(publish))}')
    if state.get('ship_runs'):
        print('One command can span no completed model requests. Missing readings are unknown.')


def publish_report(record, show):
    if not record:
        print('Publish unavailable, no boundaries')
        return
    for action, label in zip(PUBLISH[1:], ('Signed approval → publish invocation',
                                         'Publish invocation → matching receipt',
                                         'Receipt → first report (separate)')):
        part = record.get(action, dict(error='boundary pending'))
        row = part.get('row', part)
        show(label, row)
    combined = through_receipt(record)
    if combined:
        show('Publish window through receipt', combined)
    else:
        print('Publish window through receipt unavailable')
    print('Observed coordinator intervals only. Shell token cost and delayed call attribution unavailable.')


def report(n, state, publish=None):
    print(f'Release {n} | uncached input / cached input / output / total tokens / calls')
    if state.get('ship_runs'):
        print(f"Automated ship invocations {state['ship_runs']}. Combined steps may share one counter interval.")

    def show(label, row):
        result = ('unavailable, ' + row['error'] if 'error' in row
                  else ' / '.join(f'{row[k]:,}' for k in COLUMNS))
        print(f'{label}  {result}')

    publish_report(publish, show)
    measured = aggregate(state)

    def compare(label, row):
        show(label, row)
        if measured and 'error' not in row:
            parts = []
            for k in COLUMNS[:3]:
                base = row[k]
                diff = measured[k] - base
                pct = f'{diff/base:+.1%}' if base else 'no percentage'
                parts.append(f'{diff:+,} ({pct})')
            print('  Current minus reference, uncached / cached / output  ' + ' / '.join(parts))

    if not state:
        print('Release window unavailable, no start')
    else:
        for label, entry in [('Coordinator', state['coordinator']), *[
                (f'Worker {i}', e) for i,e in enumerate(state['workers'].values(), 1)]]:
            row = entry.get('result') or dict(error=entry['start'].get('error', 'window still open'
                                                    if not state.get('closed') else 'missing finish'))
            show(label, row)
        if measured:
            show('Measured window', measured)
        else:
            print('Measured window unavailable')
    for prior in (160, 161):
        compare(f'{prior} release157 worker only', baseline(prior))
    previous = STORE/f'{n-1}.json'
    if previous.exists():
        try:
            row = aggregate(json.loads(previous.read_bytes()))
            if row:
                compare(f'{n-1} measured window', row)
            else:
                print(f'{n-1} measured window unavailable')
        except (OSError, ValueError, TypeError, KeyError, AttributeError):
            print(f'{n-1} measured window unavailable')
    print('Runner window and registered workers only. Prior worker proxies differ in scope. No savings inferred.')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['start','finish','worker-start','worker-finish','auto','brief',*PUBLISH])
    parser.add_argument('code', type=int)
    args = parser.parse_args()
    release = STORE/f'{args.code}.json'
    publish = STORE/f'{args.code}.publish.json'
    path = publish if args.action in PUBLISH else release

    def read(file):
        return json.loads(file.read_bytes()) if file.exists() else {}

    if args.action == 'brief':
        brief(args.code, read(release), read(publish))
        return
    reporting = args.action == 'report'
    if reporting:
        record = read(publish)
        if 'publish-finish' not in record or 'report' in record:
            report(args.code, read(release), record)
            return
    os.umask(0o077)
    STORE.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (STORE/'lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        state = read(path)
        if reporting and 'report' in state:
            report(args.code, read(release), state)
            return
        ok = update(state, args.action)
        if state:
            with tempfile.NamedTemporaryFile(dir=STORE, delete=False) as tmp:
                tmp.write(json.dumps(state, indent=2).encode())
                tmp.flush()
                os.fsync(tmp.fileno())
            os.replace(tmp.name, path)
        if reporting:
            report(args.code, read(release), state)
        elif not ok:
            raise SystemExit('Release counter unavailable. Check the usage report.')


if __name__ == '__main__':
    main()
