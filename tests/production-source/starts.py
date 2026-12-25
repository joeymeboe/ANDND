"""Synthetic hidden setup. Never reads or writes any game workspace."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from itertools import product
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Barrier

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'campaign/production-source'))
from starts import Starts,select,hash_of,wire

KEY=b'synthetic-test-only.'*2
policy=dict(edition='fixture',pools={'one':['marker_a','marker_b','marker_c'],'two':['one','two']},
    steps=[dict(id='alpha',pool='one',fixed=None,replace=False,when=None),
           dict(id='beta',pool='one',fixed=None,replace=False,when=None),
           dict(id='gamma',pool='two',fixed='two',replace=True,when={'slot':'alpha','equals':'marker_a'}),
           dict(id='delta',pool='two',fixed=None,replace=True,when=None)])
base=dict(campaign='fixture',play='fixture',revision='one',request='start',writer='writer',mode='new')


def fail(fn):
    global refused
    try:
        fn()
    except ValueError:
        refused+=1
        return
    raise AssertionError('expected rejection')


def no_draw(_):
    raise AssertionError('unexpected draw')


def begin(v,request,source=None,draw=no_draw,**kw):
    return v.start(request,policy,admission=v.admission(request,policy,source),inherited=source,draw=draw,**kw)


def interrupt(folder):
    job=json.load(sys.stdin)
    v=Starts(folder,KEY)
    def draw(n):
        print(n,flush=True)
        return n-1
    def crash(stage):
        if stage==job['stage']:
            os._exit(93)
    begin(v,job['request'],job['source'],draw,fault=crash)
    raise AssertionError('expected interruption')


def run(folder):
    global refused
    refused=0
    results=set()
    for a,b,d in product(range(3),range(2),range(2)):
        stream=iter([a,b,d])
        values=select(policy,draw=lambda n:next(stream))
        want=list(('marker_a','marker_b','marker_c'))
        expected={'alpha':want.pop(a),'beta':want.pop(b),'delta':('one','two')[d]}
        if a==0:
            expected['gamma']='two'
        assert values==expected==select(policy,prior=values)
        results.add(wire(values))
    assert len(results)==12
    for bad in ({},dict(values,junk='fake'),dict(values,beta=values['alpha']),
                dict(values,delta='three'),dict(values,gamma='one')):
        fail(lambda:select(policy,prior=bad))
    for index in (-1,4,True):
        fail(lambda:select(policy,draw=lambda n:index))
    empty=deepcopy(policy)
    empty['pools']['one']=['marker_a']
    fail(lambda:select(empty,draw=lambda n:0))
    loop=deepcopy(policy)
    loop['steps'][0]['when']={'slot':'alpha','equals':'marker_a'}
    fail(lambda:select(loop,draw=no_draw))
    db=Starts(folder,KEY,create=True)
    fail(lambda:db.start(base,policy,draw=no_draw))
    fail(lambda:db.recover('missing','head',policy,'one'))
    inherit=dict(base,mode='inherit')
    fixed=db.inherited('fixture','fixture','one',policy,values)
    fail(lambda:begin(db,inherit))
    bad=deepcopy(fixed)
    bad['document']['choices']['alpha']='bogus'
    fail(lambda:begin(db,inherit,bad))
    fail(lambda:begin(db,dict(inherit,play='other'),fixed))
    fail(lambda:begin(db,dict(inherit,revision='two'),fixed))
    fail(lambda:begin(db,base,fixed))
    tag=hash_of(fixed)
    head=begin(db,inherit,fixed)
    assert head==begin(db,inherit,fixed) and tag==hash_of(fixed)
    assert db._load('fixture',head)['choices']==values
    fail(lambda:begin(db,base))
    fail(lambda:begin(db,dict(inherit,request='other'),fixed))
    safe=db.recover('fixture',head,policy,'one')
    assert safe==dict(play='fixture',revision='one',phase='active',sequence=0)
    assert 'marker_' not in wire(safe)
    for person in ['hero','other']:
        assert db.view('fixture',head,person)['known']=={}
    event=dict(request='one',writer='writer',slot='alpha',audience=['hero'])
    reveal=lambda x,h:db.disclose('fixture',h,x,approved=db.approval('fixture',h,x))
    fail(lambda:db.disclose('fixture',head,event,approved='bad'))
    fail(lambda:reveal(dict(event,writer='none'),head))
    fail(lambda:reveal(dict(event,slot='absent'),head))
    h2=reveal(event,head)
    assert h2==reveal(event,h2)
    fail(lambda:reveal(dict(event,audience=['other']),h2))
    fail(lambda:db.view('fixture',head,'hero'))
    assert db.view('fixture',h2,'hero')['known']=={'alpha':values['alpha']}
    assert not db.view('fixture',h2,'other')['known']
    fail(lambda:db.migrate('fixture',h2,policy,'three',{('one','two')}))
    h3=db.migrate('fixture',h2,policy,'two',{('one','two')})
    fail(lambda:db.recover('fixture',h3,policy,'one'))
    fail(lambda:db.recover('fixture',h3,dict(policy,edition='other'),'two'))
    db.close()
    db=Starts(folder,KEY)
    assert db._load('fixture',h3)['choices']==values
    assert db.recover('fixture',h3,policy,'two')['sequence']==1
    assert db.view('fixture',h3,'other')['known']=={}
    wrong=Starts(folder,bytes(32))
    fail(lambda:wrong.recover('fixture',h3,policy,'two'))
    wrong.close()
    for i,stage in enumerate(('before-selection','sealed','before-publish','published')):
        for mode in ('new','inherit'):
            requests=[]
            def draw(n):
                requests.append(n)
                return n-1
            play=mode+str(i)
            req=dict(base,play=play,mode=mode)
            source=db.inherited('fixture',play,'one',policy,values) if mode=='inherit' else None
            db.close()
            process=subprocess.run([sys.executable,'-B',__file__,'--crash',str(folder)],
                input=wire(dict(request=req,source=source,stage=stage)),text=True,
                capture_output=True,timeout=10)
            assert process.returncode==93
            requests.extend(map(int,process.stdout.splitlines()))
            db=Starts(folder,KEY)
            durable=db.db.execute('SELECT head FROM issued WHERE play=?',(play,)).fetchone()
            if stage=='before-selection':
                assert not durable and not requests
            elif stage=='published':
                assert db.recover(play,durable[0],policy,'one')['phase']=='active'
            else:
                fail(lambda:db.recover(play,durable[0],policy,'one'))
                fail(lambda:db.view(play,durable[0],'hero'))
                fail(lambda:begin(db,dict(req,request='replacement'),source))
            h=begin(db,req,source,draw)
            assert h==begin(db,req,source,no_draw)
            assert requests==([3,2,2] if mode=='new' else [])
            assert db._load(play,h)['choices']==values
            assert not db.view(play,h,'hero')['known']
            fail(lambda:db.view(play,h3,'hero'))
    calls=[]
    barrier=Barrier(2,timeout=10)
    def start(_):
        v=Starts(folder,KEY)
        try:
            return begin(v,dict(base,play='race'),draw=lambda n:calls.append(n) or 0,
                         fault=lambda stage:barrier.wait() if stage=='sealed' else None)
        finally:
            v.close()
    with ThreadPoolExecutor(max_workers=2) as pool:
        heads=list(pool.map(start,range(2)))
    assert len(set(heads))==1 and calls==[3,2,2]
    db.db.execute("delete from starts where play='race'")
    fail(lambda:begin(db,dict(base,play='race')))
    db.db.execute("update starts set body='{}' where play='fixture'")
    fail(lambda:db.recover('fixture',h3,policy,'two'))
    fail(lambda:begin(db,inherit,fixed))
    db.close()
    return dict(selections=len(results),faultRecoveries=8,concurrentStarts=2,
                concurrentCommits=1,refusals=refused,physicalPlays=0)


if __name__=='__main__':
    if sys.argv[1:2]==['--crash']:
        interrupt(Path(sys.argv[2]))
    else:
        with TemporaryDirectory() as home:
            print(json.dumps(run(Path(home)),sort_keys=True))
