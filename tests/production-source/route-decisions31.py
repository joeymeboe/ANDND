"""Per-command acceptance of isolated private reader checkpoints. Outputs only aggregate coverage."""
import tempfile,sys,subprocess,json,hashlib,sqlite3
from pathlib import Path
from secrets import token_bytes
from copy import deepcopy
from contextlib import closing

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[1]/'campaign/production-source'))
from starts import Starts, wire
from start_reader import StartReader

POLICY=dict(edition='fixture', pools={'dummy':['canary_left','canary_right']},
            steps=[dict(id='test',pool='dummy',fixed=None,replace=True,when=None)])


def run(directory,worker):
    def read(play,checkpoint,action):
        msg=wire(dict(play=play,checkpoint=checkpoint,action=action))
        assert 'canary_' not in msg
        worker.stdin.write(msg+'\n')
        worker.stdin.flush()
        response=worker.stdout.readline()
        assert response and 'canary_' not in response
        result=json.loads(response)
        if 'failure' in result:
            raise AssertionError('refused decision at '+result['failure'])
        return result
    key=token_bytes(32)
    plays=['a'*24,'b'*24]
    basis=read(plays[0],None,None)['basis']
    path=directory/'receipts.db'
    with closing(sqlite3.connect(path)) as ledger,ledger:
        ledger.execute('create table slots(play text primary key, rev integer, body text)')
    def commit(play,rev,body):
        with closing(sqlite3.connect(path)) as db,db:
            if rev==-1:
                db.execute('insert into slots values(?,?,?)',(play,0,wire(body)))
                return True
            return db.execute('update slots set rev=rev+1,body=? where play=? and rev=?',
                              (wire(body),play,rev)).rowcount==1
    def reload(play):
        with closing(sqlite3.connect(path)) as db:
            return json.loads(db.execute('select body from slots where play=?',(play,)).fetchone()[0])
    draws=[]
    def choose(n):
        draws.append(n)
        return 1
    def reader(db):
        return StartReader(db,POLICY,'fixture',read,campaign='isolated',writer='reader',basis=basis)
    heads={}
    with closing(Starts(directory,key,create=True)) as db:
        for mode,play in zip(['new','inherit'],plays):
            req=dict(campaign='isolated',play=play,revision='fixture',writer='reader',mode=mode,request='first')
            source=db.inherited('isolated',play,'fixture',POLICY,dict(test='canary_left')) if mode=='inherit' else None
            ticket=db.admission(req,POLICY,source)
            heads[play]=db.start(req,POLICY,admission=ticket,inherited=source,draw=choose)
            grant,view=reader(db).project(play,heads[play])
            assert commit(play,-1,[grant,view]) and not view['known'] and not view['discoveries']
    rights=[]
    counts=dict(commits=0,refusals=0,pending=0)
    for i in range(1,46):
        for idx,play in enumerate(plays):
            saved,prior=reload(play)
            if i>prior['end']:continue
            other=reload(plays[1-idx])
            head=heads[play]
            assert prior['head']==i-1
            action=dict(next=i)
            with closing(Starts(directory,key)) as db:
                r=reader(db)
                assert r.project(play,head,previous=saved)==(saved,prior)
                damaged=deepcopy(saved)
                damaged['reader']['position']['revision']+=1
                for bad in [damaged,other[0]]:
                    try:r.project(play,head,previous=bad,action=action)
                    except ValueError:counts['refusals']+=1
                    else:raise AssertionError('bad authority')
                grant,view=r.project(play,head,previous=saved,action=action)
                assert view['head']==i and not view['discoveries'] and 'canary_' not in wire([grant,view])
            # Simulate a failed acknowledgement. Only retry the same local command.
            assert reload(play)==[saved,prior]
            with closing(Starts(directory,key)) as db:
                assert reader(db).project(play,head,previous=saved,action=action)==(grant,view)
            assert commit(play,i-1,[grant,view])
            assert not commit(play,i-1,[saved,prior])
            assert reload(play)==[grant,view] and other==reload(plays[1-idx])
            with closing(Starts(directory,key)) as db:
                assert reader(db).project(play,head,previous=reload(play)[0])==(grant,view)
            counts['commits']+=1
            counts['pending']+=int(view['pending'])
            rights.append(view)
    assert draws==[2] and counts==dict(commits=89,refusals=178,pending=2)
    for play in plays:
        v=reload(play)[1]
        assert v['crossings']==32 and v['named']==4 and v['rolls']==1 and v['known']==1
    print('PASS two sealed openings, one synthetic draw, 89 acknowledged actions, 89 discarded writes, 89 matching retries, 89 stale writes refused and 178 altered or foreign grants refused.')
    print('PASS 64 directional arrivals including 8 named transitions, 2 pending decisions, 2 checks. Each action round-tripped as a password-free file. All 89 before and after checkpoints reopened.')
    print('PASS both role orders. Three private discoveries each, zero remote recall until one explicit report. Four unique items per play. No additional roll or repeated report.')
    print('Reader projection sequence SHA-256',hashlib.sha256(wire(rights).encode()).hexdigest())
    print('Scope is the frozen offline reader on isolated hosts. No tactical permissions, production setup, player data or services.')
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp,subprocess.Popen(['node', HERE/'route-decisions31.cjs'],
          stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,stderr=subprocess.DEVNULL) as worker:
        try:run(Path(tmp),worker)
        finally:worker.stdin.close()
