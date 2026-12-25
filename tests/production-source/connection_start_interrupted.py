"""Hard stops on either side of commit, using only the original public fixture."""
from copy import deepcopy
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
sys.path.insert(0,str(HERE.parents[1]/'campaign/production-source'))
from connection_start import admit, anchor, resume
from start_reader import StartReader
from starts import Starts, wire


def read(play,checkpoint,action):
    data=wire(dict(play=play,checkpoint=checkpoint,action=action))
    assert 'canary_' not in data
    p=subprocess.run(['node',HERE/'start-world.cjs'],input=data,text=True,
                     capture_output=True,timeout=15)
    assert not p.returncode and not p.stderr and 'canary_' not in p.stdout
    return json.loads(p.stdout)


def test(folder,mode,crash):
    key=token_bytes(32)
    play='b'*24
    policy=dict(edition='fixture',pools=dict(a=['canary_a','canary_b']),steps=[dict(id="marker",pool="a",fixed=None,replace=False,when=None)])
    req=dict(campaign='trial',play=play,revision='one',mode=mode,request='begin',writer='reader')
    basis=read(play,None,None)['basis']
    def reader(db):
        return StartReader(db,policy,'one',read,campaign='trial',writer='reader',basis=basis)
    db=Starts(folder,key,create=True)
    item=None if mode=='new' else db.inherited('trial',play,'one',policy,dict(marker='canary_a'))
    permit=db.admission(req,policy,item)
    db.close()
    store=folder/'slot.sqlite'
    store.touch(mode=0o600)
    sql=sqlite3.connect(store)
    sql.execute('create table receipt (id integer primary key, payload text)')
    sql.close()
    def reserve(data):
        raw=wire(data)
        assert 'canary_' not in raw
        slot_db=sqlite3.connect(store,isolation_level=None)
        slot_db.execute('pragma synchronous=FULL')
        slot_db.execute('insert or ignore into receipt values (1,?)',(raw,))
        retained=slot_db.execute('select payload from receipt where id=1').fetchone()[0]
        slot_db.close()
        return json.loads(retained)
    def draw(n):
        assert mode=='new' and n==2
        # A second draw would find the first one's marker.
        (folder/'selected').touch(mode=0o600,exist_ok=False)
        return 0
    def fail(stage):
        if stage==crash:
            os._exit(37)
    pid=os.fork()
    if pid==0:
        try:
            admit(reader(Starts(folder,key)),req,admission=permit,inherited=item,
                  draw=draw,reserve=reserve,fault=fail)
        except BaseException:
            os._exit(38)
        os._exit(39)
    _,status=os.waitpid(pid,0)
    assert os.waitstatus_to_exitcode(status)==37
    assert (folder/'selected').exists()==(mode=='new')
    sql=sqlite3.connect(store)
    record,=sql.execute('select payload from receipt').fetchall()
    sql.close()
    current=json.loads(record[0])
    db=Starts(folder,key)
    host=reader(db)
    head,=db.db.execute('select head from issued where play=?',(play,)).fetchone()
    phase=db._load(play,head)['phase']
    assert phase==('sealed' if crash=='before-publish' else 'active')
    def forbidden(*args):
        raise AssertionError('Unexpected reserve or draw')
    def retry(old):
        return admit(host,req,admission=permit,inherited=item,draw=forbidden,
                     current=old,reserve=forbidden)
    def deny(fn):
        try:
            fn()
        except ValueError:
            return
        raise AssertionError('Expected denial')
    altered=deepcopy(current)
    altered['anchor']='0'*64
    deny(lambda:retry(altered))
    swapped=deepcopy(current)
    swapped['grant']['reader']={}
    deny(lambda:retry(swapped))
    assert db._load(play,head)['phase']==phase
    if phase=='sealed':
        deny(lambda:resume(host,current['grant'],current['anchor']))
        # A conflicting independently retained position cannot be overwritten.
        deny(lambda:admit(host,req,admission=permit,inherited=item,draw=forbidden,reserve=lambda slot:altered))
        assert db._load(play,head)['phase']=='sealed'
    else:
        deny(lambda:retry(None))
    grant,view=retry(current)
    assert grant==current['grant'] and anchor(host,grant)==current['anchor']
    assert retry(current)==(grant,view) and 'canary_' not in wire(view)
    newer,later,receipt=resume(host,grant,current['anchor'],action='ask')
    deny(lambda:retry(dict(grant=grant,anchor=receipt)))
    assert retry(dict(grant=newer,anchor=receipt))==(newer,later)
    db.close()


if __name__=='__main__':
    try:
        for mode in ('new','inherit'):
            for stage in ('before-publish','published'):
                with TemporaryDirectory() as name:
                    test(Path(name),mode,stage)
        print('PASS 4 hard process stops, 2 before and 2 after publication. The external opening slot recovered every grant and refused premature, altered and conflicting positions.')
        print('PASS 2 synthetic selections, zero repeated or inherited draws. The public reader resumed at the later position on all four retries.')
        print('LIMIT Independent host ownership and durable compare-and-create are required. No production store, campaign start or hidden procedure opened.')
    except Exception as exc:
        print('STOP',type(exc).__name__,[x.lineno for x in traceback.extract_tb(exc.__traceback__) if 'connection_start' in x.filename])
        raise SystemExit(1)
