"""Two unrelated disposable worlds and a synthetic secret, never player state."""
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'campaign/production-source'))
from starts import Starts, wire
from start_reader import StartReader

KEY = b'public-demo-key-for-temporary-tests'*2
POLICY = dict(edition='sample', pools={'sample':['canary_blue','canary_gold']},
    steps=[dict(id='marker',pool='sample',fixed=None,replace=True,when=None)])
counts = dict(coldReaders=0,denied=0,canaries=0,newDraws=0,inheritedDraws=0,
              migrations=0,restores=0,recoveredGrants=0,physicalPlays=0)


def reader(play,checkpoint,action):
    data=wire(dict(play=play,checkpoint=checkpoint,action=action))
    assert 'canary_' not in data
    run=subprocess.run(['node',HERE/'production-source/start-world.cjs'],input=data,
                       capture_output=True,text=True,timeout=10)
    counts['coldReaders']+=1
    if run.returncode or run.stderr:
        raise ValueError('Reader unavailable')
    assert 'canary_' not in run.stdout
    return json.loads(run.stdout)


def deny(fn):
    try:
        fn()
    except ValueError:
        counts['denied']+=1
        return
    raise AssertionError('Required refusal')


def audit(surface,leak):
    for field,value in surface.items():
        assert 'canary_' not in wire(value)
        check=deepcopy(surface)
        check[field]={'leak':leak}
        hits=[k for k,v in check.items() if 'canary_' in wire(v)]
        assert hits==[field]
        counts['canaries']+=1


def run(folder):
    service=Starts(folder,KEY,create=True)
    basis=reader('start',None,None)['basis']
    def join(rev='one',identifier=basis):
        return StartReader(service,POLICY,rev,reader,campaign='test',writer='reader',basis=identifier)
    def reopen():
        nonlocal service
        service.close()
        service=Starts(folder,KEY)
    prior=None
    for mode,play,marker in [('new','fresh','canary_blue'),('inherit','prior','canary_gold')]:
        request=dict(campaign='test',play=play,revision='one',writer='reader',mode=mode,request='first')
        source=service.inherited('test', play,'one',POLICY,dict(marker=marker)) if mode=='inherit' else None
        ticket=service.admission(request,POLICY,source)
        def start():
            def draw(n):
                counts['inheritedDraws' if source else 'newDraws']+=1
                assert n==2 and not source
                return 0
            return service.start(request,POLICY,admission=ticket,inherited=source,draw=draw)
        head=start()
        q=join()
        bound,v=q.project(play,head)
        assert not v['discoveries'] and not v['pending'] and v['actions']
        def check(view):
            audit(dict(snapshot=view,labels=[x['label'] for x in view['actions']],
                       history=view['journal'],backup=bound['reader'],diagnostics={'phase':'active'}),marker)
        check(v)
        reopen()
        assert start()==head and join().project(play,head,previous=bound)==(bound,v)
        counts['restores']+=1
        if prior:
            deny(lambda:join().project(play,head,previous=prior))
        deny(lambda:join().project(play,head,previous=bound,action='confirm'))
        deny(lambda:join(identifier='0'*64).project(play,head,previous=bound))
        bad=deepcopy(bound);bad['reader']['text']+=' '
        deny(lambda:join().project(play,head,previous=bad))
        for action in ('ask','promise','cancel','promise'):
            bound,v=join().project(play,head,previous=bound,action=action)
            check(v)
        assert v['pending']=='promise'
        reopen()
        assert join().project(play,head,previous=bound)==(bound,v)
        counts['restores']+=1
        grant,accepted=join().project(play,head,previous=bound,action='confirm')
        assert accepted['discoveries']=={'marker':marker}
        reopen()
        # Lost display after publication. Renew the original host receipt,
        # re-execute the same unacknowledged command and compare every byte.
        new_head=start()
        assert grant['setup']==new_head and new_head!=head
        deny(lambda:join().project(play,head,previous=bound,action='confirm'))
        deny(lambda:join().project(play,new_head,previous=bound,action='cancel'))
        assert join().project(play,new_head,previous=bound,action='confirm')==(grant,accepted)
        counts['recoveredGrants']+=1
        bound,v=join().project(play,new_head,previous=grant,action='swap')
        assert not v['discoveries']
        check(v)
        deny(lambda:join().migrate(bound,'three',{('one','two')}))
        upgraded=join().migrate(bound,'two',{('one','two')})
        reopen()
        nexthead=upgraded['setup']
        assert join('two').project(play,nexthead,previous=upgraded)==(upgraded,v)
        deny(lambda:join().project(play,nexthead,previous=upgraded))
        back,active=join('two').project(play,nexthead,previous=upgraded,action='lead')
        assert active['discoveries']=={'marker':marker}
        prior=back
        counts['migrations']+=1
    service.close()
    assert (counts['newDraws'],counts['inheritedDraws'])==(1,0)


if __name__=='__main__':
    with TemporaryDirectory() as root:
        run(Path(root))
        print(wire(counts))
