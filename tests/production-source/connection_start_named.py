"""Restore the exact synthetic reader and movement grant across interrupted visits."""
from collections import Counter
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
from secrets import token_bytes
import json
import sqlite3
import subprocess
import sys
import traceback

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[1]/'campaign/production-source'))
from start_reader import StartReader
from starts import Starts,wire
from connection_start import admit,anchor,resume

counts=Counter()


def host(play,checkpoint,action):
    request=wire(dict(play=play,checkpoint=checkpoint,action=action))
    assert 'canary_' not in request
    result=subprocess.run(['node',HERE/'intro-next-named.cjs','--reader'],input=request,text=True,
                           capture_output=True,timeout=30)
    if result.returncode or result.stderr:
        raise ValueError('reader refused')
    assert 'canary_' not in result.stdout
    counts['processes']+=1
    return json.loads(result.stdout)


def refuse(fn,*args):
    try:fn(*args)
    except ValueError:counts['refused']+=1
    else:raise AssertionError('unexpected restore')


def trial(folder,mode):
    play=('a' if mode=='new' else 'b')*24
    key=token_bytes(32)
    policy=dict(edition='fixture',pools={'pool':['canary_a','canary_b']},
                steps=[dict(id='marker',pool='pool',fixed=None,replace=False,when=None)])
    req=dict(campaign='trial',play=play,revision='one',mode=mode,request='begin',writer='reader')
    basis=host(play,None,None)['basis']
    db=Starts(folder,key,create=True)
    original=None if mode=='new' else db.inherited('trial',play,'one',policy,dict(marker='canary_b'))
    token=db.admission(req,policy,original)
    def connect():
        return StartReader(db,policy,'one',host,campaign='trial',writer='reader',basis=basis)
    def draw(n):
        assert mode=='new' and n==2
        counts['draws']+=1
        assert counts['draws']==1
        return 0
    slots=folder/'private.sqlite'
    slots.touch(mode=0o600)
    sql=sqlite3.connect(slots)
    sql.execute('create table position (id integer primary key,data text,proof text)')
    sql.close()
    def store(expected,record):
        text=wire(record)
        assert 'canary_' not in text
        conn=sqlite3.connect(slots,isolation_level=None)
        try:
            conn.execute('pragma synchronous=FULL')
            if expected is None:
                conn.execute('insert into position values (1,?,?)',(text,record['anchor']))
            else:
                saved=conn.execute('update position set data=?,proof=? where id=1 and proof=?',
                                 (text,record['anchor'],expected))
                if saved.rowcount!=1:
                    raise ValueError('stale position')
            return json.loads(conn.execute('select data from position').fetchone()[0])
        finally:
            conn.close()
    def current():
        conn=sqlite3.connect(slots)
        try:
            data,proof=conn.execute('select data,proof from position').fetchone()
            kept=json.loads(data)
            assert kept['anchor']==proof
            return kept
        finally:
            conn.close()
    opening,view=admit(connect(),req,admission=token,draw=draw,inherited=original,reserve=lambda r:store(None,r))
    assert not view['pending'] and not view['crossings'] and not view['discoveries']
    assert current()['grant']==opening
    initial=current()
    old_pending=None
    for action,want,pending in [('preview',0,True),('cancel',0,False),('preview',0,True),
                                 ('half',16,False),('finish',32,False)]:
        old=current()
        grant,view,mark=resume(connect(),old['grant'],old['anchor'],action=action)
        assert (view['crossings'],view['pending'])==(want,pending) and mark!=old['anchor']
        assert grant['setup']==opening['setup'] and not view['discoveries']
        if action=='cancel':
            assert mark!=initial['anchor']
        if action=='preview':
            if old_pending is not None:
                assert mark!=old_pending['anchor']
                refuse(resume,connect(),old_pending['grant'],mark)
            else:
                old_pending=dict(grant=grant,anchor=mark)
        record=dict(grant=grant,anchor=mark)
        assert store(old['anchor'],record)==record
        refuse(store,old['anchor'],old)
        refuse(resume,connect(),old['grant'],mark)
        altered=deepcopy(grant)
        altered['reader']['state']['sequence']+=1
        refuse(resume,connect(),altered,mark)
        db.close()
        db=Starts(folder,key)
        held=current()
        again=admit(connect(),req,admission=token,draw=draw,inherited=original,current=held)
        assert again==(grant,view) and anchor(connect(),grant)==mark
        counts['reopens']+=1
    assert view['returned'] and view['crossings']==32
    counts['journeys']+=1
    db.close()


if __name__=='__main__':
    try:
        for mode in ('new','inherit'):
            with TemporaryDirectory() as folder:
                trial(Path(folder),mode)
        print('PASS',counts['journeys'],'complete staged journeys, 64 directional comparisons,',counts['reopens'],
              'independent position reopens across',counts['processes'],'fresh readers.')
        print('PASS 1 synthetic selection, zero inherited selections or redraws.',counts['refused'],
              'late writes, altered grants and stale actions refused across preview, stop, reissue, midpoint and return.')
        print('LIMIT Synthetic writer and owner-only temporary slots. Named approaches remain comparisons. No live setup, campaign selection or actual play approval.')
    except Exception as e:
        print('STOP',type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__) if 'connection_start' in x.filename])
        raise SystemExit(1)
