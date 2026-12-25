"""Recover private direct observations through the actual trial authorities."""
from collections import Counter
from contextlib import closing
import json
from pathlib import Path
import runpy
from secrets import token_bytes
import subprocess
import sys
from tempfile import TemporaryDirectory
import traceback

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'campaign/room-host39'))
trial = runpy.run_path(str(HERE/'production-intro37.py'))
h = trial['h']
from intro37 import Continuations
from intro_witness39 import Review
from room_writer import RoomWriter
import delayed_context37 as delayed

counts = Counter()


def deny(fn, *args):
    try:
        fn(*args)
    except ValueError:
        counts['denied'] += 1
        return
    raise AssertionError('Expected refusal')


def setup(db, host, index):
    play = h.HOSTS[index]
    req = dict(campaign='trial', play=play, revision='fixture', writer='reader',
               mode='inherit' if index else 'new', request='first')
    prior = db.inherited('trial', play, 'fixture', h.POLICY, dict(marker='canary_b')) if index else None
    received = []
    def retain(slot):
        received.append(slot)
        return slot
    h.admit(host, req, admission=db.admission(req,h.POLICY,prior),
            inherited=prior, draw=lambda size: 0, reserve=retain)
    return received[0]


def exercise(folder, view, child, basis, paths, chains, scenario, editor, source):
    key = token_bytes(32)
    def reader(db):
        return h.StartReader(db,h.POLICY,'fixture',view,campaign='trial',writer='reader',basis=basis)
    def room(db,index):
        return RoomWriter(reader(db),index,chains,continuation=paths[index] if scenario is not None else None)
    def capture(expected):
        child.stdin.write(h.wire(dict(expected=expected, index=index, scenario=scenario,
                                      number=number, previous=previous, challenge=number==0))+'\n')
        child.stdin.flush()
        line = child.stdout.readline()
        assert line
        return json.loads(line)
    def review():
        return Review('editor', lambda: current, capture)

    with closing(h.Starts(folder,key,create=True)) as db:
        host = reader(db)
        room(db,0).create()
        if scenario is not None:
            Continuations.create(host)
        openings = []
        for index, path in enumerate(paths):
            writer = room(db,index)
            head = writer.begin(setup(db, host, index))
            older = clock = previous = None
            for number in range(41 if scenario is None else path['leg']):
                packet = capture(None)
                expected = dict(key=h.hash_of([basis,writer.play,number+1,packet['previous']]),cursor=number+1)
                head = writer.publish(dict(writer.current(head),**packet,expected=expected))
                if scenario is not None:
                    continue
                current = (writer,head)
                before = db.db.total_changes
                observed = review().recover()
                assert not observed['permissions'] and not observed['paused']
                counts['arrivals'] += 1
                if older:
                    deny(review().recheck, older)
                if observed['direct']:
                    counts['positive'] += 1
                    older = observed['direct'][0]
                    if counts['positive'] == 1:
                        with closing(h.Starts(folder,key)) as other:
                            current = (room(other,index),head)
                            assert review().recheck(older) == dict(source='direct',permissions=[])
                        current = (writer,head)
                        deny(review().recheck, '0'*64)
                if number == 0 and index == 0:
                    deny(Review, 'player', lambda: current, capture)
                    group, raw = source
                    deny(review().timing,'story',editor,raw,group)
                    clock = review().timing('source',editor,raw,group)
                    t = next(t for t in clock.offers() if t['clock'] in ('second','round'))
                    args = (t,t['clock'],t['occurrence'],None)
                    result = clock.compare(*args)
                    assert result['state'] == 'pending'
                    assert review().timing('source',editor,raw,group).compare(*args) == result
                    deny(clock.compare,t,'other',t['occurrence'],None)
                if number == 1 and clock:
                    deny(clock.offers)
                    deny(clock.compare,*args)
                    deny(review().timing('source',editor,raw,group).compare,*args)
                    now = current
                    def flip(expected):
                        nonlocal current
                        result = capture(expected)
                        current = prior
                        return result
                    deny(Review('editor',lambda: current,flip).recover)
                    current = now
                prior = current
                assert db.db.total_changes == before
                if number == 40:
                    _, grant, position = writer.observation(head)
                    _, view0, _ = h.resume(host,grant,position)
                    assert view0['reports'] == 1 and view0['complete']
                    assert db._load(grant['play'],grant['setup'])['events'] == []
            openings.append(head)
            if scenario is not None:
                current = (writer,head)
                deny(review().recover)
    if scenario is None:
        return

    for index,path in enumerate(paths):
        rows = path['traces'][scenario]['rows']
        kinds = [r['kind'] for r in rows]
        stops = [0]
        if scenario == 0:
            stops.extend([kinds.index('walking'),kinds.index('initiative'),
                          max(i for i,k in enumerate(kinds) if k in ('initiative','reaction'))+1,
                          kinds.index('return')])
        stops.extend(range(len(rows)-4,len(rows)))
        def ledger(db):
            return room(db,index).continuation(openings[index])
        with closing(h.Starts(folder,key)) as db:
            head = ledger(db).begin()
        clock = None
        for j,row in enumerate(rows):
            with closing(h.Starts(folder,key)) as db:
                live = ledger(db)
                if j:
                    head = live.acknowledge(head,row)
                if j not in stops:
                    continue
                number = stops.index(j)
                previous = rows[j-1]['stamp'] if j else path['entry']
                current = (live,head)
                before = db.db.total_changes
                result = review().recover()
                assert result['direct'] == [] and result['permissions'] == []
                counts['reopens'] += 1
                counts['paused'] += result['paused']
                group, raw = source
                if j == 0:
                    clock = review().timing('source',editor,raw,group)
                    t = next(t for t in clock.offers() if t['clock'] in ('second','round'))
                    assert clock.compare(t,t['clock'],t['occurrence'],None)['state']=='pending'
                elif row['kind'] == 'review':
                    deny(clock.offers)
                    deny(review().timing,'source',editor,raw,group)
                elif row['kind'] == 'cancel':
                    assert not result['paused']
                    deny(review().timing('source',editor,raw,group).compare,t,t['clock'],t['occurrence'],None)
                    counts['cancel'] += 1
                assert db.db.total_changes == before and live.recover(head) == row


def main():
    if not __debug__:
        raise ValueError
    data = delayed.verified()
    group = next(row['group'] for row in data['rows'].values() if row['lane']=='elapsed')
    editor = delayed.Editor(data['revision'])
    raw = delayed.R.Editor(data['revision']).export('source',group)
    with subprocess.Popen(['node',HERE/'production-witness39.cjs'],text=True,cwd=HERE.parent,
                          stdin=subprocess.PIPE,stdout=subprocess.PIPE) as child:
        try:
            basis,paths = trial['manifest']()
            chains = trial['receipt']('ae8cce08d6a45cb9bf46c15c3a380284deb0665e345f4131d933f5bec1db1fea')['attachments']['chains']
            with h.reader_process(basis) as view:
                for scenario in (None,0,1):
                    with TemporaryDirectory() as folder:
                        exercise(Path(folder),view,child,basis,paths,chains,scenario,editor,(group,raw))
        finally:
            child.stdin.close()
            assert child.wait(timeout=60)==0
    assert counts['arrivals']==82 and counts['positive']==41
    assert counts['reopens']==28 and counts['cancel']==4 and counts['paused']==18
    print('PASS',counts['arrivals'],'verified arrivals including',counts['positive'],
          'with direct evidence. Independent roll and inspection comparison. Two histories include reports.')
    print('PASS',counts['reopens'],'cold observations including',counts['paused'],
          'paused and four cancellations across both signed-game paths and starts.')
    print('PASS',counts['denied'],'host refusals. Clock comparison stays pending across recovery and expires on advance. Zero disclosure writes.')
    print('HOLD Private comparison only. No actor-budget interval, scheduled time, effect, narration or player disclosure.')


if __name__=='__main__':
    try:
        main()
    except Exception as error:
        locations=[p.lineno for p in traceback.extract_tb(error.__traceback__) if p.filename==__file__]
        print('HOLD',type(error).__name__,locations,file=sys.stderr)
        raise SystemExit(1)
