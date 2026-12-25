"""Cold format-1 setup restores. Restricted intro is only read by a synthetic reader."""
from copy import deepcopy
import json
from pathlib import Path
import sqlite3
from subprocess import run
import sys
from tempfile import TemporaryDirectory

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[1]/'campaign/production-source'))
from starts import Starts,hash_of,wire
from start_reader import StartReader
from starts_transfer import recover_store

KEY=b'disposable-start-transfer-only-00'
POLICY=dict(edition='fixture',pools={'demo':['canary_one','canary_two']},
            steps=[dict(id='marker',pool='demo',fixed=None,replace=False,when=None)])
stats=dict(imports=0,inherited=0,fresh=0,stagedRoundTrips=0,granted=0,silentRecipients=0,
           reads=0,sourceUnchanged=0,repeatedImports=0,refusals=0,draws=0,coldRestores=0,
           setupReplacements=0,realPlays=0)


def consume(script):
    def reader(play,checkpoint,action):
        packet=wire(dict(play=play,checkpoint=checkpoint,action=action))
        assert 'canary_' not in packet
        proc=run(['node',HERE/script],text=True,input=packet,capture_output=True,timeout=15)
        assert proc.returncode==0 and not proc.stderr and 'canary_' not in proc.stdout
        stats['reads']+=1
        return json.loads(proc.stdout)
    return reader


def deny(fn):
    try:
        fn()
    except ValueError:
        stats['refusals']+=1
        return
    raise AssertionError('rejection missing')


def exercise(base):
    source=base/'source'
    target=base/'target'
    for folder in (source,target):
        folder.mkdir(mode=0o700)
    source_db=Starts(source,KEY,create=True)
    cases=[]
    for idx in range(4):
        staged=idx<2
        mode='inherit' if idx%2 else 'new'
        engine=consume('route-start.cjs' if staged else 'start-world.cjs')
        play='abcd'[idx]*24
        request=dict(campaign='isolated',play=play,revision='one',request='first',writer='reader',mode=mode)
        inherited=source_db.inherited('isolated',play,'one',POLICY,dict(marker='canary_two')) if mode=='inherit' else None
        auth=source_db.admission(request,POLICY,inherited)
        def draw(n):
            assert n==2 and mode=='new'
            stats['draws']+=1
            return 0
        head=source_db.start(request,POLICY,admission=auth,inherited=inherited,draw=draw)
        basis=engine(play,None,None)['basis']
        def link(db,version):
            return StartReader(db,POLICY,version,engine,campaign='isolated',writer='reader',basis=basis)
        host=link(source_db,'one')
        grant,view=host.project(play,head)
        for action in (['roundtrip'] if staged else ['ask','promise','confirm']):
            grant,view=host.project(play,grant['setup'],previous=grant,action=action)
        prior=grant
        grant=host.migrate(grant,'two',{('one','two')})
        receipt=dict(play=play,head=grant['setup'],grant=hash_of(grant))
        assert link(source_db,'two').project(play,grant['setup'],previous=grant)==(grant,view)
        if staged:
            assert not view['discoveries'] and view['returned']
        else:
            assert view['discoveries']=={'marker':'canary_two' if idx%2 else 'canary_one'}
        cases.append((engine,basis,receipt,grant,view,prior))
    source_db.close()
    original=(source/'starts.sqlite').read_bytes()
    target_db=Starts(target,KEY,create=True)
    for idx,(engine,basis,receipt,grant,view,prior) in enumerate(cases):
        def client(db=target_db,rev='two',stamp=basis,writer='reader',policy=POLICY,campaign='isolated'):
            return StartReader(db,policy,rev,engine,campaign=campaign,writer=writer,basis=stamp)
        recipient=client()
        for changed in [client(rev='one'),client(stamp='0'*64),client(writer='other'),
                        client(policy=dict(POLICY,edition='other')),client(campaign='other')]:
            deny(lambda:recover_store(source,changed,receipt,grant))
        for change in [dict(head='stale'),dict(grant='foreign'),dict(play=cases[idx-1][2]['play'])]:
            deny(lambda:recover_store(source,recipient,dict(receipt,**change),grant))
        bad=deepcopy(grant)
        bad['tag']='changed'
        deny(lambda:recover_store(source,recipient,dict(receipt,grant=hash_of(bad)),bad))
        deny(lambda:recover_store(source,recipient,dict(receipt,grant=hash_of(prior),head=prior['setup']),prior))
        deny(lambda:recover_store(target,recipient,receipt,grant))
        assert target_db.db.execute('SELECT COUNT(*) FROM starts').fetchone()==(idx,)
        assert recover_store(source,recipient,receipt,grant)==(grant,view)
        stats['imports']+=1
        stats['inherited' if idx%2 else 'fresh']+=1
        assert recover_store(source,recipient,receipt,grant)==(grant,view)
        stats['repeatedImports']+=1
        target_db.close()
        target_db=Starts(target,KEY)
        active=client(db=target_db)
        assert active.project(receipt['play'],receipt['head'],previous=grant)==(grant,view)
        stats['coldRestores']+=1
        if idx<2:
            stats['stagedRoundTrips']+=1
        else:
            stats['granted']+=1
            next_grant,next_view=active.project(receipt['play'],receipt['head'],previous=grant,action='swap')
            assert not next_view['discoveries'] and 'canary_' not in wire(next_view)
            stats['silentRecipients']+=1
        upgraded=active.migrate(grant,'three',{('two','three')})
        deny(lambda:recover_store(source,active,receipt,grant))
        assert client(db=target_db,rev='three').project(receipt['play'],upgraded['setup'],previous=upgraded)==(upgraded,view)
        assert original==(source/'starts.sqlite').read_bytes()
        stats['sourceUnchanged']+=1
    target_db.close()
    scratch=base/'extra'
    scratch.mkdir(mode=0o700)
    wrong=Starts(scratch,b'x'*32,create=True)
    deny(lambda:recover_store(source,client(db=wrong),receipt,grant))
    wrong.close()
    db=Starts(scratch,KEY)
    corrupt=base/'corrupt'
    corrupt.mkdir(mode=0o700)
    file=corrupt/'starts.sqlite'
    file.write_bytes(original)
    file.chmod(0o600)
    test=client(db=db)
    wal=corrupt/'starts.sqlite-wal'
    wal.touch(mode=0o600)
    deny(lambda:recover_store(corrupt,test,receipt,grant))
    wal.unlink()
    conn=sqlite3.connect(file)
    conn.execute("UPDATE starts SET body='{}' WHERE play=?",(receipt['play'],))
    conn.commit()
    conn.close()
    deny(lambda:recover_store(corrupt,test,receipt,grant))
    assert db.db.execute('SELECT COUNT(*) FROM starts').fetchone()==(0,)
    db.close()
    assert stats['draws']==2 and stats['imports']==4


if __name__=='__main__':
    try:
        with TemporaryDirectory() as directory:
            exercise(Path(directory))
        print(wire(stats))
    except Exception as ex:
        tb=ex.__traceback__
        while tb.tb_next:
            tb=tb.tb_next
        raise SystemExit('Cold transfer refused at line '+str(tb.tb_lineno)) from None
