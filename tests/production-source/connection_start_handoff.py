"""Bind the restricted room-level handoff to two synthetic host starts.

All process pipes and temporary stores are private. All reports are aggregate.
"""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing,contextmanager
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
from secrets import token_bytes
from tempfile import TemporaryDirectory
import json
import os
import sqlite3
import subprocess
import sys
import traceback

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path[:0]=[str(ROOT/'campaign/production-source'),str(ROOT)]
from connection_graph import publish,seal
from starts import Starts,wire,hash_of
from start_reader import StartReader
from connection_start import admit,resume,anchor

CONTROLS=HERE/'intro-next-handoff.cjs'
HOSTS=['a'*24,'b'*24]
POLICY=dict(edition='fixture',pools={'dummy':['canary_a','canary_b']},
    steps=[dict(id='marker',pool='dummy',fixed=None,replace=False,when=None)])
stats=Counter()


def fingerprints(files):
    return {str(p.relative_to(ROOT)):sha256(p.read_bytes()).hexdigest() for p in files}


def read():
    r,w=os.pipe()
    with os.fdopen(r,'rb') as stream,ThreadPoolExecutor(max_workers=1) as pool:
        pending=pool.submit(stream.read)
        try:
            run=subprocess.run(['node',CONTROLS,str(w)],pass_fds=(w,),capture_output=True,timeout=90)
        finally:
            os.close(w)
        payload=pending.result()
    assert run.returncode==0 and not run.stderr and run.stdout.startswith(b'PASS ')
    proof=json.loads(payload)
    result=json.loads(run.stdout[5:])
    assert result==dict(visits=82,named=10,denied=316,aside=10,locations=16,noSocket=5,assignments=0)
    assert proof['restrict']==dict(authority='review-only',permissions=[],assignments=[],physical=False,tactical=False)
    assert len(proof['controls'])==16 and len({x['control'] for x in proof['controls']})==16
    assert len({x['record'] for x in proof['controls']})==16
    assert sum(x['candidates'] for x in proof['controls'])==76
    assert [len(set(rows)) for rows in proof['chains']]==[41,41]
    return proof,result


def inventory():
    proof,counts=read()
    repeat,restored=read()
    assert repeat==proof and counts==restored
    inventory=dict(format='review.inventory.1',authority='authoring-only',permissions=[],
      attachments=proof,counts=counts,code=fingerprints([CONTROLS,HERE/'party-decisions31.cjs',
        ROOT/'campaign/production-source/intro-next-handoff.cjs',ROOT/'campaign/room-exceptions31.cjs',
        ROOT/'campaign/room-decision31.cjs',ROOT/'campaign/room-party31.cjs']),
      approvals=dict(physical=False,placement=False,release=False,production=False))
    receipt=publish(inventory)
    print('15 PASS',receipt)
    print('15 PASS 16 locations, 64 dispositions, 86 bindings, 32 directions, 82 party transfers, '
          '10 named only and 10 explicit steps aside. Two independent loaders agree on all receipts.')
    print('15 PASS 316 denials per load. No new assignments among 76 candidates. Five locations have zero candidates.')
    return proof['basis'],receipt


def refuse(func):
    try:func()
    except ValueError:stats['denied']+=1
    else:raise AssertionError('expected refusal')


@contextmanager
def reader_process(basis):
    with subprocess.Popen(['node',CONTROLS,'--host'],text=True,stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE,stderr=subprocess.DEVNULL) as child:
        def check(play,checkpoint,action):
            message=wire(dict(play=play,checkpoint=checkpoint,action=action))
            assert 'canary_' not in message
            child.stdin.write(message+'\n')
            child.stdin.flush()
            line=child.stdout.readline()
            assert line and 'canary_' not in line
            payload=json.loads(line)
            if 'refused' in payload:
                raise ValueError('history')
            assert payload['basis']==basis and payload['events']==[]
            assert set(payload['view'])=={'play','actor','cursor','pending','named','items','reports','returned','complete'}
            assert set(payload['checkpoint'])=={'key','cursor'}
            return payload
        try:
            yield check
        finally:
            child.stdin.close()
            assert child.wait(timeout=60)==0
            stats['readerProcesses']+=1


def exercise(folder,basis,inventory):
    secret=token_bytes(32)
    path=folder/'host.db'
    path.touch(mode=0o600)
    def query(sql,params=(),expect=False):
        with closing(sqlite3.connect(path)) as host,host:
            row=host.execute(sql,params)
            if expect and row.rowcount!=1:
                raise ValueError('stale host')
            return row.fetchone()
    query('create table positions(play text primary key, current text, body text)')
    def store(play,prior,body):
        raw=wire(body)
        assert 'canary_' not in raw
        if prior is None:
            query('insert into positions values(?,?,?)',(play,body['anchor'],raw),True)
        else:
            query('update positions set current=?, body=? where play=? and current=?',
                  (body['anchor'],raw,play,prior),True)
        return current(play)
    def current(play):
        head,data=query('select current,body from positions where play=?',(play,))
        slot=json.loads(data)
        assert slot['anchor']==head
        return slot
    def pick(n):
        assert n==2 and not stats['draws']
        stats['draws']+=1
        return 0
    def never(_):raise AssertionError('unexpected selection')
    sessions={}
    results=[]
    with closing(Starts(folder,secret,create=True)) as db,reader_process(basis) as read:
        for play,mode in zip(HOSTS,('new','inherit')):
            req=dict(campaign='trial',play=play,revision='fixture',request='first',writer='reader',mode=mode)
            prior=None if mode=='new' else db.inherited('trial',play,'fixture',POLICY,dict(marker='canary_b'))
            admission=db.admission(req,POLICY,prior)
            def open_reader(key=basis):
                return StartReader(db,POLICY,'fixture',read,campaign='trial',writer='reader',basis=key)
            def activate(host,draw=never,source=prior):
                return admit(host,req,admission=admission,inherited=source,draw=draw,
                             reserve=lambda slot:store(play,None,slot))
            refuse(lambda:activate(open_reader('f'*64)))
            if prior:
                forged=deepcopy(prior)
                forged['document']['choices']['marker']='canary_a'
                refuse(lambda:activate(open_reader(),source=forged))
            grant,view=activate(open_reader(),pick if mode=='new' else never)
            assert not view['cursor'] and not view['items'] and not view['reports'] and not view['discoveries']
            assert current(play)['grant']==grant and grant['setup']
            sessions[play]=(req,admission,deepcopy(prior),grant['setup'])
            assert query('select count(*) from positions where play=?',(play,))==(1,)
            refuse(lambda:activate(open_reader()))
            stats['starts']+=1
    # Stop after publication, after the first named arrival, midway, and on
    # return. Each reader rebuilds both independent route histories from disk.
    previous=0
    for target in (1,21,41,41):
        with closing(Starts(folder,secret)) as db,reader_process(basis) as read:
            for index,play in enumerate(HOSTS):
                req,ticket,original,initial=sessions[play]
                reader=StartReader(db,POLICY,'fixture',read,campaign='trial',writer='reader',basis=basis)
                saved=current(play)
                grant,view=admit(reader,req,admission=ticket,inherited=original,current=saved,draw=never)
                assert saved['grant']==grant and saved['anchor']==anchor(reader,grant)
                assert grant['setup']==initial and view['cursor']==previous and not view['discoveries']
                if original:
                    assert db._load(play,initial)['choices']==original['document']['choices']
                stats['reopens']+=1
                foreign=current(HOSTS[1-index])
                refuse(lambda:resume(reader,foreign['grant'],saved['anchor']))
                bad=deepcopy(grant)
                bad['reader']['cursor']+=1
                refuse(lambda:resume(reader,bad,saved['anchor']))
                refuse(lambda:read(play,bad['reader'],None))
                refuse(lambda:resume(reader,grant,saved['anchor'],action={'next':previous+2}))
                for ordinal in range(previous+1,target+1):
                    old=current(play)
                    action={'next':ordinal}
                    request=lambda:resume(reader,old['grant'],old['anchor'],action=action)
                    grant,view,head=request()
                    assert request()==(grant,view,head) and current(play)==old
                    assert grant['setup']==initial and view['cursor']==ordinal and not view['discoveries']
                    assert store(play,old['anchor'],dict(grant=grant,anchor=head))==current(play)
                    refuse(lambda:store(play,old['anchor'],old))
                    refuse(lambda:resume(reader,old['grant'],head))
                    stats['actions']+=1
                    stats['lostWrites']+=1
                    results.append(view)
                if target==1:assert view['named']==1
                if target==41:
                    assert view['returned'] and view['complete'] and view['items']==4 and view['reports']==1
                    assert view['named']==5
                    refuse(lambda:resume(reader,grant,current(play)['anchor'],action={'next':42}))
                assert db._load(play,initial)['events']==[]
        previous=target
    assert stats['starts']==2 and stats['draws']==1 and stats['actions']==82 and stats['reopens']==8
    procedure=dict(format='review.start.1',authority='authoring-only',permissions=[],inventory=inventory,
        reader=basis,policy=hash_of(POLICY),views=seal(results),counts=dict(stats),
        code=fingerprints([Path(__file__),*[ROOT/'campaign/production-source'/n for n in
                     ('connection_start.py','starts.py','start_reader.py')]]),
        limits=dict(physical=False,placement=False,production=False))
    print('17 PASS',publish(procedure))
    print('17 PASS',json.dumps(stats,sort_keys=True))
    print('17 PASS one fresh synthetic selection, zero inherited or repeated draws. '
          'Both setup heads remained unchanged and no concealed value entered a reader request or result.')


if __name__=='__main__':
    try:
        if not __debug__:raise RuntimeError()
        basis,receipt=inventory()
        with TemporaryDirectory() as tmp:
            exercise(Path(tmp),basis,receipt)
    except Exception as exc:
        print('STOP',type(exc).__name__,[f.lineno for f in traceback.extract_tb(exc.__traceback__)])
        sys.exit(1)
