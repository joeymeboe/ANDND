"""The policy oracle uses ordinary sets and enumerates all possible paths."""
from copy import deepcopy
from itertools import product
from math import perm
from pathlib import Path
from secrets import token_bytes
from tempfile import TemporaryDirectory
import json
import subprocess
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[1]/'campaign/production-source'))
from connection_start import eligible,admit,anchor,resume
from starts import Starts,wire
from start_reader import StartReader

stats=dict(safe=0,unsafe=0,branches=0,draws=0,refused=0,restores=0,openingReads=0,readerReads=0)


def reference(policy):
    def follow(index,state,pool,draws):
        if index==len(policy['steps']):
            return [draws]
        row=policy['steps'][index]
        cond=row['when']
        if cond is not None and state.get(cond['slot'])!=cond['equals']:
            return follow(index+1,state,pool,draws)
        choices=pool[row['pool']]
        if row['fixed'] is not None:
            choices=choices.intersection({row['fixed']})
        if not choices:
            raise ValueError('Exhausted policy')
        result=[]
        for card in choices:
            later=pool.copy()
            if not row['replace']:
                later[row['pool']]=pool[row['pool']].difference({card})
                assert card not in later[row['pool']]
            draft={**state,row['id']:card}
            result+=follow(index+1,draft,later,draws+(row['fixed'] is None))
        return result
    return follow(0,{},dict((p,set(v)) for p,v in policy['pools'].items()),0)


def deny(fn):
    try:
        fn()
    except ValueError:
        stats['refused']+=1
        return
    raise AssertionError('Expected refusal')


def slot(name,pool='a',fixed=None,replace=False,when=None):
    return dict(id=name,pool=pool,fixed=fixed,replace=replace,when=when)


def audit():
    for n,m in product(range(1,4),repeat=2):
        pools=dict(a=['x','y','z'][:n],b=['x','u','v'][:m])
        for p,q,f,g,r,t,dep in product('ab','ab',[None,'x'],[None,'x'],[True,False],[True,False],[0,1,2,3]):
            steps=[slot('first',replace=r),slot('second',p,f,t,
              dict(slot='first',equals='x') if dep&1 else None),
              slot('third',q,g,False,dict(slot='second',equals='x') if dep&2 else None),
              slot('last','a',when=dict(slot='first',equals='x'))]
            policy=dict(edition='fixture',pools=pools,steps=steps)
            try:
                outcomes=reference(policy)
            except ValueError:
                stats['unsafe']+=1
                deny(lambda:eligible(policy))
            else:
                result=eligible(policy)
                stats['safe']+=1
                stats['branches']+=len(outcomes)
                assert (len(outcomes),min(outcomes),max(outcomes))==(
                    result['outcomes'],result['minimumDraws'],result['maximumDraws'])
    assert stats['safe']+stats['unsafe']==2304
    large=dict(edition='fixture',pools={'a':['a'+str(i) for i in range(256)]},
               steps=[slot('s'+str(i)) for i in range(64)])
    long=eligible(large)
    assert long['outcomes']==perm(256,64) and long['states']==65
    assert long['minimumDraws']==long['maximumDraws']==64
    deny(lambda:eligible(large,limit=64))
    print('PASS',stats['safe'],'complete procedures and',stats['branches'],'paths independently enumerated.',stats['unsafe'],'impossible policies refused. A 256-card, 64-step permutation matched in 65 states.')


def fixture(folder,script):
    staged=script=='route-start.cjs'
    def read(play,checkpoint,action):
        data=wire(dict(play=play,checkpoint=checkpoint,action=action))
        assert 'canary_' not in data
        r=subprocess.run(['node',HERE/script],input=data,text=True,capture_output=True,timeout=15)
        assert not r.returncode and not r.stderr and 'canary_' not in r.stdout
        stats['readerReads']+=1
        if checkpoint is None:
            stats['openingReads']+=1
        return json.loads(r.stdout)
    policy=dict(edition='fixture',pools=dict(a=['canary_a','canary_b']),
                steps=[slot('marker')])
    unsafe=deepcopy(policy)
    unsafe['steps'].append(slot('later',fixed='canary_a'))
    basis=read('a'*24,None,None)['basis']
    key=token_bytes(32)
    db=Starts(folder,key,create=True)
    def connect(p=policy,stamp=basis,writer='reader'):
        return StartReader(db,p,'one',read,campaign='trial',writer=writer,basis=stamp)
    def draw(n):
        assert n==2
        stats['draws']+=1
        return 1
    def impossible(n):
        raise AssertionError('Unexpected draw')
    for i,mode in enumerate(['new','inherit']):
        play='ab'[i]*24
        req=dict(campaign='trial',play=play,revision='one',mode=mode,request='begin',writer='reader')
        # The fresh branch is unsafe when the first card consumes a later
        # fixed choice. An exact safe inherited result still has to load.
        p=policy if not i else unsafe
        item=db.inherited('trial',play,'one',p,dict(marker='canary_b',later='canary_a')) if i else None
        token=db.admission(req,p,item)
        def start(host=None,choice=impossible,permit=token,body=item,fault=lambda stage:None):
            return admit(host or connect(p),req,admission=permit,draw=choice,inherited=body,fault=fault)
        if not i:
            deny(lambda:start(connect(unsafe),permit=db.admission(req,unsafe)))
        else:
            fake=deepcopy(item)
            fake['document']['choices']['marker']='canary_a'
            deny(lambda:start(body=fake,permit=db.admission(req,p,fake)))
        deny(lambda:start(connect(p,writer='foreign')))
        deny(lambda:start(connect(p,'f'*64)))
        deny(lambda:start(permit='0'*64))
        deny(lambda:start(body={} if not i else None))
        assert db.db.execute('select count(*) from issued').fetchone()==(i,)
        def crash(stage):
            if stage=='sealed':
                raise InterruptedError()
        try:
            start(choice=impossible if i else draw,fault=crash)
        except InterruptedError:
            pass
        else:
            raise AssertionError('Missing interruption')
        db.close()
        db=Starts(folder,key)
        opening,view=start()
        assert not view['discoveries'] and 'canary_' not in wire([opening,view])
        host=connect(p)
        mark=anchor(host,opening)
        assert resume(host,opening,mark)==(opening,view,mark)
        grant=opening
        commands=['roundtrip'] if staged else ['ask','promise','cancel','promise']
        for action in commands:
            old=grant
            proof=mark
            grant,view,mark=resume(host,grant,mark,action=action)
            assert old['setup']==grant['setup'] and proof!=mark
            assert 'canary_' not in wire([grant,view])
            deny(lambda:resume(host,old,mark))
            deny(lambda:resume(host,grant,proof))
            deny(lambda:resume(host,grant,'0'*64))
            edited=deepcopy(grant)
            edited['reader']={}
            deny(lambda:resume(host,edited,mark))
            db.close()
            db=Starts(folder,key)
            host=connect(p)
            assert resume(host,grant,mark)==(grant,view,mark)
            stats['restores']+=1
        # Reissuing the first admission cannot roll the reader back.
        deny(lambda:start())
        def retry(kept,proof):
            return admit(host,req,admission=token,draw=impossible,inherited=item,
                         current={'grant':kept,'anchor':proof})
        deny(lambda:retry(opening,mark))
        assert retry(grant,mark)==(grant,view)
        if staged:
            assert view['returned']
        else:
            committed,after,current=resume(host,grant,mark,action='confirm')
            assert after['discoveries']=={'marker':'canary_b'}
            deny(lambda:resume(host,grant,mark))
            deny(lambda:resume(host,grant,mark,action='cancel',acknowledged=committed['setup']))
            assert resume(host,grant,mark,action='confirm',acknowledged=committed['setup'])==(committed,after,current)
            _,partner,_=resume(host,committed,current,action='swap')
            assert not partner['discoveries'] and 'canary_' not in wire(partner)
    assert db.db.execute('select count(*) from starts').fetchone()==(2,)
    db.close()


def run():
    audit()
    before=stats['refused']
    for script in ['start-world.cjs','route-start.cjs']:
        with TemporaryDirectory() as folder:
            fixture(folder,script)
    assert stats['draws']==2 and stats['restores']==10
    print('PASS two synthetic policies, four sealed interruptions. Two fresh draws, zero inherited draws or redraws. Both staged reader circuits and both public grant recoveries passed.')
    print('PASS',stats['readerReads'],'reader processes,',stats['restores'],'reopens and',stats['refused']-before,'invalid admissions, stale positions or altered grants refused.')
    print('LIMIT Disposable setup and independent host anchors. No established setup, writer replacement or campaign deployment.')


if __name__=='__main__':
    try:
        run()
    except Exception as exc:
        import traceback
        print('STOP',type(exc).__name__,[x.lineno for x in traceback.extract_tb(exc.__traceback__) if x.filename==__file__])
        raise SystemExit(1)
