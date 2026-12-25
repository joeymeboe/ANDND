"""Compare protected room interactions with the independent trial reader.

Two full orders and two pairs paused at their separate branch anchors.
The browser never receives a ticket or database access. No real saves,
production hosts, API calls, recordings, signed writes or network traffic.
"""
from collections import Counter
from contextlib import closing, contextmanager
import json
import os
from pathlib import Path
import runpy
from secrets import token_bytes
from select import select
import subprocess
import sys
from tempfile import TemporaryDirectory
import traceback


HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path[:0] = [str(HERE/'production-source'), str(ROOT/'campaign'),
                str(ROOT/'campaign/room-host39')]
import connection_start_handoff as h
from android_bound31 import receipt
from connection_start import admit
from start_reader import StartReader
from starts import Starts, wire
from intro37 import Continuations
from room_writer import RoomWriter


counts = Counter()


@contextmanager
def browser():
    r, output = os.pipe()
    incoming, w = os.pipe()
    with subprocess.Popen(['node', HERE/'production-room39.cjs', str(r), str(w)],
                          cwd=ROOT, pass_fds=(r,w), stdin=subprocess.DEVNULL,
                          stdout=subprocess.DEVNULL) as child:
        os.close(r)
        os.close(w)
        try:
            with os.fdopen(incoming, 'rb', buffering=0) as src, os.fdopen(output, 'wb', buffering=0) as dst:
                def receive():
                    assert select([src], [], [], 60)[0]
                    line = src.readline(2048)
                    assert line.endswith(b'\n') and b'canary_' not in line
                    return json.loads(line)
                def send(data):
                    raw = (wire(data)+'\n').encode()
                    assert len(raw) < 2048 and b'canary_' not in raw
                    assert dst.write(raw) == len(raw)
                yield receive, send
                assert child.wait(timeout=15) == 0
        finally:
            if child.poll() is None:
                child.terminate()


def deny(fn):
    try:
        fn()
    except ValueError:
        counts['denied'] += 1
        return
    raise AssertionError('Expected closed trial')


def exercise(path, trial, basis, view, chains, openings, receive, send):
    secret = token_bytes(32)
    heads = []
    def reader(db):
        return StartReader(db, h.POLICY, 'fixture', view, campaign='trial', writer='reader', basis=basis)
    def writer(db, order):
        return RoomWriter(reader(db), order, chains, continuation=openings[order] if trial else None)
    with closing(Starts(path, secret, create=True)) as db:
        writer(db, 0).create()
        Continuations.create(reader(db))
        for i, identity in enumerate(h.HOSTS):
            first = []
            def save(slot):
                first.append(slot)
                return slot
            def draw(n):
                assert n == 2 and i == 0 and not first
                counts['draws'] += 1
                return 0
            request = dict(campaign='trial', play=identity, revision='fixture', writer='reader',
                           request='first', mode='inherit' if i else 'new')
            prior = db.inherited('trial', identity, 'fixture', h.POLICY, dict(marker='canary_b')) if i else None
            admission = db.admission(request, h.POLICY, prior)
            admit(reader(db), request, admission=admission, draw=draw, inherited=prior, reserve=save)
            assert len(first) == 1
            slot = writer(db, i)
            heads.append(slot.begin(first[0]))
            deny(lambda: slot.begin(first[0]))
            deny(lambda: slot.continuation(heads[i]))
            deny(lambda: slot.observation(heads[i]))
            deny(lambda: RoomWriter(reader(db), i, chains, continuation=None if trial else openings[i]).current(heads[i]))
    for i in range(2):
        count = 0
        end = openings[i]['leg'] if trial else 41
        def other(db):
            return db.db.execute('SELECT head,body FROM room_trials WHERE play=?', (h.HOSTS[1-i],)).fetchone()
        with closing(Starts(path, secret)) as db:
            unchanged = other(db)
        while True:
            op, payload = receive()
            with closing(Starts(path, secret)) as db:
                slot = writer(db, i)
                assert other(db) == unchanged
                if op == 'read':
                    assert payload is None
                    send(slot.current(heads[i]))
                    continue
                if op == 'finish':
                    assert payload is None and count == end
                    deny(lambda: slot.current(heads[i]))
                    if trial:
                        continuation = slot.continuation(heads[i])
                        expected = continuation.begin()
                        rows = openings[i]['traces'][trial-1]['rows']
                        assert continuation.recover(expected) == rows[0]
                        for row in rows[1:]:
                            expected = continuation.acknowledge(expected, row)
                            counts['observations'] += 1
                    else:
                        deny(lambda: slot.continuation(heads[i]))
                    assert other(db) == unchanged
                    break
                assert op == 'publish'
                before = slot.current(heads[i])
                assert before['checkpoint']['cursor'] == count
                assert all(payload[k] == v for k,v in before.items())
                altered = 'f'*64
                if count == 0 or count+1 == end:
                    wrong = [dict(order=1-i), dict(anchor=heads[1-i]), dict(previous=altered),
                             dict(movement=altered), dict(expected=payload['checkpoint']),
                             dict(checkpoint=payload['expected'])]
                    if trial and count+1 == end:
                        wrong.append(dict(entry=altered))
                    for patch in wrong:
                        deny(lambda: slot.publish(dict(payload, **patch)))
                    assert slot.current(heads[i]) == before
                issued = slot.publish(payload)
                assert issued != heads[i]
            # Discard the reply and re-open on disk. An exact retry must
            # recover the same acknowledgment without advancing twice.
            with closing(Starts(path, secret)) as db:
                fresh = writer(db, i)
                deny(lambda: fresh.current(heads[i]))
                deny(lambda: fresh.publish(dict(payload, entry=altered)))
                heads[i] = fresh.publish(payload)
                assert heads[i] == issued and other(db) == unchanged
                source, grant, anchor = fresh.observation(heads[i])
                assert source is fresh.reader and grant['reader'] == payload['expected'] and anchor
                if count == 0:
                    db.db.execute('BEGIN')
                    try:
                        db.db.execute('UPDATE room_trials SET head=? WHERE play=?', (altered, h.HOSTS[i]))
                        deny(lambda: fresh.current(altered))
                    finally:
                        db.db.execute('ROLLBACK')
                count += 1
                counts['writes'] += 1
                send(True)
        if trial:
            with closing(Starts(path, secret)) as db:
                again = writer(db, i).continuation(heads[i])
                assert again.recover(expected) == rows[-1] and rows[-1]['kind'] == 'finished'
                deny(again.begin)
                counts['branches'] += 1
        send(True)


def main():
    basis, paths = runpy.run_path(str(HERE/'production-intro37.py'))['manifest']()
    chains = receipt('ae8cce08d6a45cb9bf46c15c3a380284deb0665e345f4131d933f5bec1db1fea')['attachments']['chains']
    with h.reader_process(basis) as view, browser() as (receive, send):
        for trial in range(3):
            with TemporaryDirectory() as folder:
                exercise(Path(folder), trial, basis, view, chains, paths, receive, send)
        op, stats = receive()
        assert op == 'stats' and set(stats) == {'images','manual','taps','labels','stopped','stale','guarded','named'}
        assert all(type(n) is int and 0 <= n < 256 for n in stats.values())
        send(True)
    assert counts['draws'] == 3 and counts['writes'] == 122
    assert counts['branches'] == 4 and counts['observations'] == 129
    print('PASS 320 and 390 desktop review, two full protected orders and four isolated branch arrivals.')
    print('PASS', stats['taps'], 'object selections,', stats['labels'], 'labels,', stats['manual'],
          'staged approaches,', stats['named'], 'named and', stats['guarded'], 'guarded comparisons.')
    print('PASS', stats['stopped'], 'interruptions,', stats['stale'], 'stale or failed surfaces, no requests or page errors.')
    print('PASS', counts['writes'], 'atomic reader writes and lost-reply recoveries,', counts['denied'],
          'refusals. Three fresh draws, three inherited starts, no changes to sibling plays.')
    print('PASS 16 signed runtime sections unchanged from 0.37 to 0.38. Four frozen continuations,',
          counts['observations'], 'acknowledgments and four cold terminal reopens.')
    print('HOLD Disposable editor comparisons only. No new authorities or hosted Android acceptance.')


if __name__ == '__main__':
    try:
        if not __debug__:
            raise RuntimeError('Checks disabled')
        main()
    except Exception as error:
        lines = [(Path(f.filename).name, f.lineno) for f in traceback.extract_tb(error.__traceback__)
                 if f.filename == __file__ or f.filename.endswith(('room_writer.py', 'production-intro37.py'))]
        print('HOLD protected room', type(error).__name__, lines[:6], file=sys.stderr)
        raise SystemExit(1)
