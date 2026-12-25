"""Recover a midpoint with a separately retained reader position.

Only the accepted room host receives route inputs. The verifier never opens a
private report or exports the setup domain. All starts and stores are fixtures.
"""
from contextlib import closing, contextmanager
from dataclasses import dataclass
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import subprocess
import traceback

import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT/'campaign/production-source'))
from roster_v2 import seal
from connection_start import admit, anchor, resume
from starts import Starts, hash_of, wire
from start_reader import StartReader
from starts_transfer import recover_store

HOSTS = ['a'*24, 'b'*24]
POLICY = dict(edition='fixture', pools={'dummy':['canary_a', 'canary_b']},
    steps=[dict(id='marker', pool='dummy', fixed=None, replace=False, when=None)])
CONTROLS = HERE/'intro-next-handoff.cjs'
DOMAIN = b'synthetic-28-disposable-domain-31'
INVENTORY = 'ae8cce08d6a45cb9bf46c15c3a380284deb0665e345f4131d933f5bec1db1fea'
PROCEDURE = '15d0bebb1c35adff0e99e1873a2ea96588d13314bc29ee88e69493ae7ffe309b'


@contextmanager
def reader_process(expected=None):
    # The host communicates only progress and aggregate status. Do not
    # request the internal inventory or log a refused operation.
    with subprocess.Popen(['node', CONTROLS, '--host'], text=True, stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as child:
        def read(play, checkpoint, action):
            request = wire(dict(play=play, checkpoint=checkpoint, action=action))
            assert 'canary_' not in request
            child.stdin.write(request+'\n')
            child.stdin.flush()
            line = child.stdout.readline()
            assert line and 'canary_' not in line
            result = json.loads(line)
            assert not result['events'] and result['basis'] == basis
            assert set(result['checkpoint']) == {'cursor', 'key'}
            assert set(result['view']) == {'play','actor','cursor','pending','named','items',
                                          'reports','returned','complete'}
            return result
        try:
            basis = expected
            # Discover the opaque reader basis from the first opening.
            # The restored paths must reproduce the pinned digest below.
            if basis is None:
                request = wire(dict(play=HOSTS[0], checkpoint=None, action=None))
                child.stdin.write(request+'\n')
                child.stdin.flush()
                response = child.stdout.readline()
                assert response and 'canary_' not in response
                opening = json.loads(response)
                assert opening['view']['cursor'] == 0 and not opening['events']
                basis = opening['basis']
            yield basis, read
        finally:
            child.stdin.close()
            assert child.wait(timeout=60) == 0


def verify_chain(basis, steps):
    # Reconstruct the accepted procedure digest from the *restored* paths.
    # The original run's counts are public inputs, not counts for this test.
    def public(item, expected):
        lines = (ROOT/f'evidence/production/{item}/handoff31.log').read_text().splitlines()
        assert lines[0] == f'{item} PASS {expected}'
        return lines
    public(15, INVENTORY)
    counts = json.loads(public(17, PROCEDURE)[1].removeprefix('17 PASS '))
    assert all(len(steps[p]) == 41 for p in HOSTS)
    views = [view for lo, hi in ((0, 1), (1, 21), (21, 41))
             for play in HOSTS for view in steps[play][lo:hi]]
    code = [HERE/'connection_start_handoff.py', *[ROOT/'campaign/production-source'/name
            for name in ('connection_start.py', 'starts.py', 'start_reader.py')]]
    proof = dict(format='review.start.1', authority='authoring-only', permissions=[],
                 inventory=INVENTORY, reader=basis, policy=hash_of(POLICY),
                 views=seal(views), counts=counts, code={str(p.relative_to(ROOT)): sha256(p.read_bytes()).hexdigest() for p in code},
                 limits=dict(physical=False, placement=False, production=False))
    assert seal(proof) == PROCEDURE


@dataclass(frozen=True)
class Position:
    grant: dict
    view: dict
    mark: str

    def receipt(self):
        return dict(play=self.grant['play'], head=self.grant['setup'], grant=hash_of(self.grant))

    def advance(self, reader):
        nxt = Position(*resume(reader, self.grant, self.mark, action={'next': self.view['cursor']+1}))
        assert nxt.grant['setup'] == self.grant['setup'] and nxt.mark != self.mark
        assert not nxt.view['discoveries']
        return nxt


def fingerprint(folder):
    with (folder/'starts.sqlite').open('rb') as stream:
        return sha256(stream.read()).digest()


def heads(store):
    result = dict(store.db.execute('SELECT play,head FROM issued'))
    assert result == dict(store.db.execute('SELECT play,head FROM starts'))
    return result


def exercise(base):
    source, target = base/'closed', base/'restore'
    for path in (source, target):
        path.mkdir(mode=0o700)
    denied = []
    def refuse(fn):
        try:
            fn()
        except ValueError:
            denied.append(1)
        else:
            raise AssertionError('expected refusal')

    def link(db, read):
        return StartReader(db, POLICY, 'fixture', read, campaign='trial', writer='reader', basis=basis)

    draws = []
    def pick(count):
        assert not draws and count == 2
        draws.append(1)
        return 0

    first, latest, next_step = {}, {}, {}
    steps = {p: [] for p in HOSTS}
    with closing(Starts(source, DOMAIN, create=True)) as db, reader_process() as (basis, read):
        reader = link(db, read)
        for play, mode in zip(HOSTS, ('new', 'inherit')):
            prior = None if mode == 'new' else db.inherited(
                'trial', play, 'fixture', POLICY, dict(marker='canary_b'))
            req = dict(campaign='trial', play=play, revision='fixture', request='first',
                       writer='reader', mode=mode)
            token = db.admission(req, POLICY, prior)
            grant, view = admit(reader, req, admission=token, inherited=prior, draw=pick)
            first[play] = Position(grant, view, anchor(reader, grant)).advance(reader)
            steps[play].append(first[play].view)
        assert len(draws) == 1 and len(heads(db)) == 2
    # No subsequent change to this backup. Its setup heads can remain current
    # even though both known reader positions have advanced twenty times.
    original = fingerprint(source)
    with closing(Starts(source, DOMAIN)) as db, reader_process(basis) as (_, read):
        for play in HOSTS:
            reader = link(db, read)
            current = first[play]
            for _ in range(20):
                current = current.advance(reader)
                steps[play].append(current.view)
            assert current.view['cursor'] == 21 and current.mark != first[play].mark
            latest[play] = current
            next_step[play] = current.advance(reader)
    assert fingerprint(source) == original

    retained = {}
    with closing(Starts(target, DOMAIN, create=True)) as db, reader_process(basis) as (_, read):
        # Reverse import order. A failed second import must keep its neighbor.
        for play in reversed(HOSTS):
            reader = link(db, read)
            saved, old = latest[play], first[play]
            assert saved.receipt()['head'] == old.receipt()['head']
            before = fingerprint(target)
            refuse(lambda: recover_store(source, reader, saved.receipt(), old.grant))
            refuse(lambda: recover_store(source, reader, old.receipt(), saved.grant))
            assert fingerprint(target) == before and heads(db) == retained

            # The temporary installation has written both rows, but the new
            # reader fails its final projection. Force a real SQL rollback.
            reached = []
            def interrupt(*args):
                if db.db.in_transaction:
                    assert heads(db) == {**retained, play: saved.grant['setup']}
                    reached.append(True)
                    raise ValueError('disconnected')
                return read(*args)
            refuse(lambda: recover_store(source, link(db, interrupt), saved.receipt(), saved.grant))
            assert reached == [True] and not db.db.in_transaction
            assert fingerprint(target) == before and heads(db) == retained
            assert recover_store(source, reader, saved.receipt(), saved.grant) == (saved.grant, saved.view)
            retained[play] = saved.grant['setup']
            assert heads(db) == retained
            # Lose the host's acknowledgement here. The receiver retries on
            # a new connection and a new reader below.

    recovered = fingerprint(target)
    with closing(Starts(target, DOMAIN)) as db, reader_process(basis) as (_, read):
        reader = link(db, read)
        for play in HOSTS:
            saved, old = latest[play], first[play]
            assert recover_store(source, reader, saved.receipt(), saved.grant) == (saved.grant, saved.view)
            assert Position(*resume(reader, saved.grant, saved.mark)) == saved
            refuse(lambda: resume(reader, old.grant, saved.mark))
            refuse(lambda: resume(reader, saved.grant, old.mark))
            current = saved.advance(reader)
            assert current == next_step[play]
            steps[play].append(current.view)
            for _ in range(19):
                current = current.advance(reader)
                steps[play].append(current.view)
            assert current.view['complete'] and current.view['returned']
            assert current.view['reports'] == 1 and current.view['items'] == 4
            # Both valid prior pairs would still identify the same setup.
            # Only the independent current host anchor certifies the return.
            for stale in (old, saved):
                refuse(lambda: resume(reader, stale.grant, current.mark))
            assert heads(db) == retained
    assert fingerprint(source) == original and fingerprint(target) == recovered
    assert len(denied) == 14 and len(draws) == 1
    verify_chain(basis, steps)


if __name__ == '__main__':
    try:
        if not __debug__:
            raise RuntimeError()
        with TemporaryDirectory() as folder:
            exercise(Path(folder))
    except Exception as exc:
        lines = [f.lineno for f in traceback.extract_tb(exc.__traceback__)]
        raise SystemExit(f'STOP {type(exc).__name__} {lines}') from None
    print('PASS Reconstructed the accepted 17 procedure digest with 15 inventory pin and 82 combined views.')
    print('PASS Both orders. Closed first-arrival backup, independent step 21 positions, exact next results and 40 restored transfers to return.')
    print('PASS Two rollback faults after insertion, two cold acknowledgement retries, 12 stale combinations refused. Neighbor and original bytes preserved.')
    print('SCOPE Synthetic desktop format 1 only. One new draw, zero inherited or recovery draws. No live or device authority.')
