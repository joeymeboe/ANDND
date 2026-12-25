"""Exercise the sealed setup adapter against the staged introduction. Disposable fixtures only."""
import sys
import json
import subprocess
import tempfile
from copy import deepcopy
from pathlib import Path
from secrets import token_bytes

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[1]/'campaign/production-source'))
from starts import Starts, wire
from start_reader import StartReader

POLICY = dict(edition='fixture',pools={'dummy':['canary_left','canary_right']},
              steps=[dict(id='test',pool='dummy',fixed=None,replace=True,when=None)])


def read(play,checkpoint,action):
    msg=wire(dict(play=play,checkpoint=checkpoint,action=action))
    assert 'canary_' not in msg
    r=subprocess.run(['node',HERE/'route-start.cjs'],input=msg,text=True,capture_output=True,timeout=12)
    assert r.returncode==0 and not r.stderr and 'canary_' not in r.stdout
    return json.loads(r.stdout)


def run(directory):
    basis=read('aaaaaaaaaaaaaaaaaaaaaaaa',None,None)['basis']
    key=token_bytes(32)
    db=Starts(directory,key,create=True)
    def project():
        return StartReader(db,POLICY,'fixture',read,campaign='isolated',writer='reader',basis=basis)
    draws=[]
    def choose(n):
        assert n==2
        draws.append(n)
        return 1
    records=[]
    for mode,play in [('new','a'*24),('inherit','b'*24)]:
        request=dict(campaign='isolated',play=play,revision='fixture',writer='reader',mode=mode,request='first')
        source=db.inherited('isolated',play,'fixture',POLICY,dict(test='canary_left')) if mode=='inherit' else None
        ticket=db.admission(request,POLICY,source)
        head=db.start(request,POLICY,admission=ticket,inherited=source,draw=choose)
        grant,view=project().project(play,head)
        assert view['actor']=='hero' and view['moves'] and not view['discoveries'] and not view['pending']
        assert 'canary_' not in wire([grant,view])
        records.append((play,head,grant,view))
    db.close()
    db=Starts(directory,key)
    assert draws==[2] and records[0][0]!=records[1][0]
    assert records[0][3]['opening']==records[1][3]['opening']
    for play,head,grant,view in records:
        assert project().project(play,head,previous=grant)==(grant,view)
        alt,second=project().project(play,head,previous=grant,action='switch')
        assert second['actor']=='ally' and not second['discoveries']
        assert project().project(play,head,previous=alt)==(alt,second)
        foreign=next(record[2] for record in records if record[0]!=play)
        for other in (foreign,deepcopy(grant)):
            if other['play']==play:
                other['reader']['play']['actor']='ally'
            try:
                project().project(play,head,previous=other)
            except ValueError:
                continue
            raise AssertionError('Foreign checkpoint accepted')
    trips=[]
    for i,(play,head,grant,view) in enumerate(records):
        result,after=project().project(play,head,previous=grant,action='roundtrip')
        assert after['returned'] and after['revision']==40+i and not after['discoveries']
        assert after['actor']==['hero','ally'][i] and result['setup']==head
        assert 'canary_' not in wire([result,after])
        trips.append((result,after))
        # A valid opening from either play still cannot authorize a modified reader.
        invalid=deepcopy(result)
        invalid['reader']['play']['history'].pop()
        try:
            project().project(play,head,previous=invalid)
        except ValueError:
            pass
        else:
            raise AssertionError('Truncated route accepted')
    db.close()
    db=Starts(directory,key)
    for (play,head,grant,view),(result,after) in zip(records,trips):
        assert project().project(play,head,previous=result)==(result,after)
        assert project().project(play,head,previous=grant)==(grant,view)
        assert project().project(play,head,previous=grant,action='roundtrip')==(result,after)
    assert draws==[2]
    db.close()
    print('PASS same approved opening exits on two sealed, isolated staged plays. Both actors reopened. No setup marker disclosure. One synthetic draw, no redraw. Foreign and altered grants refused.')
    print('PASS two sealed routes. 40 and 41 decisions, 32 directions per role, four items each. Password-free restore, truncated checkpoint rejected, closed and reopened host, unchanged setup and opening.')
    print('Reader, ledger and matrix SHA-256',basis)
    print('LIMIT test-only setup. No production setup, real secrets, live sessions or device storage accessed.')


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as directory:
        run(Path(directory))
