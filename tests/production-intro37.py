"""Two isolated sealed starts, each tested on both signed-game branches.
Requires the existing project Python environment and pngjs in NODE_PATH.
"""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from copy import deepcopy
import json
import os
from pathlib import Path
from secrets import token_bytes
import subprocess
import sys
from tempfile import TemporaryDirectory
import traceback

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
sys.path[:0]=[str(HERE/'production-source'),str(ROOT/'campaign')]
import connection_start_handoff as h
from android_bound31 import receipt
from connection_start import admit, resume
from start_reader import StartReader
from starts import Starts, hash_of, wire
from intro37 import Continuations

PINS=['de46b4e1624e4672d36e976af52e173a06c25049d9c20938bf8255944e0b2833','5ef37e1a7c064d96d85e81471884b7be417eacf7f0dc7a6f7b95bcd6345c69d9']
COUNTS=Counter()


def reject(fn):
    try:
        fn()
    except ValueError:
        COUNTS['denied']+=1
        return
    raise AssertionError('Expected refusal')


def manifest():
    procedure=receipt('15d0bebb1c35adff0e99e1873a2ea96588d13314bc29ee88e69493ae7ffe309b')
    inv=receipt(procedure['inventory'])
    assert procedure['policy']==hash_of(h.POLICY) and not any(procedure['limits'].values())
    assert procedure['reader']==inv['attachments']['basis'] and not any(inv['approvals'].values())
    r,w=os.pipe()
    with os.fdopen(r,'rb') as src, ThreadPoolExecutor(max_workers=1) as pool:
        pending=pool.submit(src.read)
        try:
            run=subprocess.run(['node',HERE/'production-intro37.cjs',str(w)],cwd=ROOT,
                    pass_fds=(w,),timeout=120,capture_output=True)
        finally:
            os.close(w)
        assert run.returncode==0 and not run.stdout and not run.stderr
        paths=json.loads(pending.result())
    assert [hash_of(path) for path in paths]==PINS
    log=(ROOT/'evidence/production/16/intro36.log').read_text().splitlines()
    for idx,point in enumerate(paths):
        leg=point['leg']
        assert leg==[8,12][idx]
        assert point['movement']==inv['attachments']['chains'][idx][leg-1]
        results=[row['result'] for row in point['traces']]
        assert len(set(results))==2
        assert log[idx+1]==('PASS opening %d entry %s combat %s alternate %s reopens 12'%
                            (idx+1,point['entry'],*results))
    return procedure['reader'],paths


def run(folder, view, basis, paths, scenario):
    # Each scenario has its own temporary database. One active continuation
    # per play, even if the two comparison scripts share their opening.
    key=token_bytes(32)
    held=[]
    def draw(n):
        assert n==2 and len(held)==0
        COUNTS['draws']+=1
        return 0
    def host(db):
        return StartReader(db,h.POLICY,'fixture',view,campaign='trial',writer='reader',basis=basis)
    with closing(Starts(folder,key,create=True)) as db:
        reader=host(db)
        Continuations.create(reader)
        for i,play in enumerate(h.HOSTS):
            req=dict(campaign='trial',play=play,revision='fixture',writer='reader',
                     mode='inherit' if i else 'new',request='first')
            prior=db.inherited('trial',play,'fixture',h.POLICY,dict(marker='canary_b')) if i else None
            admission=db.admission(req,h.POLICY,prior)
            def initial(slot):
                held.append(slot)
                return slot
            grant,opening=admit(reader,req,admission=admission,inherited=prior,draw=draw,reserve=initial)
            assert opening['cursor']==0 and not opening['discoveries']
            base=grant['setup']
            position=held[i]['anchor']
            for n in range(1,paths[i]['leg']+1):
                grant,v,position=resume(reader,grant,position,action={'next':n})
                assert v['cursor']==n and grant['setup']==base and not v['discoveries']
                COUNTS['transfers']+=1
            held[i]=dict(grant=grant,position=position)
            COUNTS['openings']+=1
    def session(db,i):
        return Continuations(host(db),**held[i],approved=paths[i],comparison=PINS[i])
    def snapshot(db,idx):
        return db.db.execute('SELECT head,body FROM intro_reviews WHERE play=?',(h.HOSTS[idx],)).fetchone()
    heads=[]
    with closing(Starts(folder,key)) as db:
        for i,path in enumerate(paths):
            live=session(db,i)
            bad=deepcopy(path)
            bad['traces'][0]['rows'][-1]['actor']='unknown'
            reject(lambda:Continuations(host(db),**held[i],approved=bad,comparison=PINS[i]))
            reject(lambda:Continuations(host(db),held[i]['grant'],held[1-i]['position'],path,
                                        comparison=PINS[i]))
            heads.append(live.begin())
            reject(live.begin)
    for i,path in enumerate(paths):
        tape=path['traces'][scenario]['rows']
        other=path['traces'][1-scenario]['rows']
        with closing(Starts(folder,key)) as db:
            control=snapshot(db,1-i)
        for j,frame in enumerate(tape[1:],1):
            before=heads[i]
            with closing(Starts(folder,key)) as db:
                live=session(db,i)
                assert live.recover(before)==tape[j-1]
                bad=dict(frame,actor='ally' if frame['actor']=='hero' else 'hero')
                reject(lambda:live.acknowledge(before,bad))
                reject(lambda:live.acknowledge(heads[1-i],frame))
                if j+1<len(tape):
                    reject(lambda:live.acknowledge(before,tape[j+1]))
                # Both first choices are legal. A later command must stay
                # on the branch that won the first compare-and-swap.
                if 1<j<len(other):
                    reject(lambda:live.acknowledge(before,other[j]))
                assert live.recover(before)==tape[j-1]
                # Drop the response after the actual durable commit.
                issued=live.acknowledge(before,frame)
                assert issued!=before
            with closing(Starts(folder,key)) as db:
                fresh=session(db,i)
                reject(lambda:fresh.recover(before))
                reject(lambda:fresh.acknowledge(before,bad))
                if j==1:
                    reject(lambda:fresh.acknowledge(before,other[1]))
                current=fresh.acknowledge(before,frame)
                assert current==issued and fresh.recover(current)==frame
                assert snapshot(db,1-i)==control
                heads[i]=current
                COUNTS['acks']+=1
                COUNTS[frame['kind']]+=1
        with closing(Starts(folder,key)) as db:
            live=session(db,i)
            reject(lambda:live.acknowledge(heads[i],other[1]))
            reject(live.begin)
            assert live.recover(heads[i])==tape[-1]
            _,body=snapshot(db,i)
            assert 'canary_' not in body and len(body)<256
            assert not db._load(h.HOSTS[i],held[i]['grant']['setup'])['events']
            # Even a valid JSON position is refused if the authenticated
            # cursor was changed. Roll back this test-only corruption.
            db.db.execute('BEGIN')
            try:
                bad=dict(json.loads(body),cursor=1)
                db.db.execute('UPDATE intro_reviews SET body=? WHERE play=?',(wire(bad),h.HOSTS[i]))
                reject(lambda:live.recover(heads[i]))
            finally:
                db.db.execute('ROLLBACK')
            assert live.recover(heads[i])==tape[-1]
            assert snapshot(db,1-i)==control


def main():
    assert sys.flags.optimize==0
    basis,paths=manifest()
    with h.reader_process(basis) as view:
        for scenario in [0,1]:
            with TemporaryDirectory() as temp:
                run(Path(temp),view,basis,paths,scenario)
    assert COUNTS['openings']==4 and COUNTS['transfers']==40 and COUNTS['draws']==2
    assert COUNTS['review']==8 and COUNTS['cancel']==COUNTS['finished']==4
    assert COUNTS['return']==COUNTS['reaction']==2
    print('PASS signed 0.36 and 0.37 rules and vaults. Four app continuations match the prior matrix, 24 portable restores and 24 cold vault reopens per build.')
    print('PASS two isolated pairs of protected openings, two fresh draws, no inherited redraw, zero disclosure events.')
    print('PASS',COUNTS['acks'],'compare-and-swap acknowledgments, lost responses, cold retries and untouched other slots.')
    print('PASS',COUNTS['denied'],'refusals, including stale, crossed, switched, reordered, tampered and terminal cases.')
    print('PASS comparison fingerprints',*PINS)
    print('HOLD Separate offline comparison only. No new source, movement, placement, production host, device or release permissions.')


if __name__=='__main__':
    try:
        if not __debug__: raise RuntimeError('Checks disabled')
        main()
    except Exception as error:
        locations=[p.lineno for p in traceback.extract_tb(error.__traceback__) if p.filename==__file__]
        print('HOLD',type(error).__name__,locations,file=sys.stderr)
        raise SystemExit(1)
