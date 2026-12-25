"""In-memory test coordinator for approved synthetic starts and a test-only WebView.
Only ordinals, opaque fingerprints and public counters cross this boundary.
Never feed a real user profile, policy, authority, prompt or start to this harness.
"""
import json, sys, traceback
from secrets import token_bytes
from pathlib import Path
from contextlib import closing
from tempfile import TemporaryDirectory
import connection_start_handoff as h
from connection_graph import BASE, seal, private
from starts import Starts, hash_of
from connection_start import admit, resume, anchor
from start_reader import StartReader

def receipt(tag):
    p=BASE/('connection-'+tag+'.json')
    private(p)
    d=json.loads(p.read_bytes())
    assert seal(d)==tag and d['authority']=='authoring-only' and d['permissions']==[]
    assert d['code']==h.fingerprints([h.ROOT/k for k in d['code']])
    return d

def send(data):
    text=json.dumps(data,separators=(',',':'))
    assert 'canary' not in text
    print(text,flush=True)

def test():
    start=receipt('15d0bebb1c35adff0e99e1873a2ea96588d13314bc29ee88e69493ae7ffe309b')
    assert start['inventory']=='ae8cce08d6a45cb9bf46c15c3a380284deb0665e345f4131d933f5bec1db1fea'
    inv=receipt(start['inventory'])
    assert start['reader']==inv['attachments']['basis'] and start['policy']==hash_of(h.POLICY)
    assert not any(start['limits'].values()) and not any(inv['approvals'].values())
    selected=0
    def draw(n):
        nonlocal selected
        assert n==2 and selected==0
        selected+=1
        return 0
    with TemporaryDirectory() as base, h.reader_process(start['reader']) as view:
        key=token_bytes(32)
        folder=Path(base)
        with closing(Starts(folder,key,create=True)) as db:
            pass
        for i,play in enumerate(h.HOSTS):
            all_heads={}
            def store(first):
                assert not all_heads
                all_heads[0]=first
                return all_heads[0]
            def host(db):
                return StartReader(db,h.POLICY,'fixture',view,campaign='trial',writer='reader',basis=start['reader'])
            with closing(Starts(folder,key)) as db:
                mode='inherit' if i else 'new'
                req=dict(campaign='trial',play=play,revision='fixture',request='first',writer='reader',mode=mode)
                old=db.inherited('trial',play,'fixture',h.POLICY,dict(marker='canary_b')) if i else None
                ticket=db.admission(req,h.POLICY,old)
                opening,v=admit(host(db),req,admission=ticket,inherited=old,draw=draw,reserve=store)
                assert opening==all_heads[0]['grant'] and v['cursor']==0 and not v['discoveries']
                send([i,0])
            for n,proof in enumerate(inv['attachments']['chains'][i],1):
                with closing(Starts(folder,key)) as db:
                    reader=host(db)
                    c=all_heads[n-1]
                    old_grant=c['grant']
                    assert old_grant['setup']==opening['setup'] and c['anchor']==anchor(reader,old_grant)
                    def offer():
                        return resume(reader,old_grant,c['anchor'],action={'next':n})
                    g,v,new=offer()
                    assert g['setup']==opening['setup'] and v['cursor']==n and not v['discoveries']
                    send([i,n,proof,v['actor'],v['items'],v['reports'],v['named']])
                    line=sys.stdin.readline()
                    assert json.loads(line)==[i,n,proof] and offer()==(g,v,new)
                    assert n not in all_heads and c==all_heads[n-1]
                    all_heads[n]=dict(grant=g,anchor=new)
                    assert not db._load(play,opening['setup'])['events']
            assert v['complete'] and v['returned'] and v['items']==4 and v['reports']==1 and v['named']==5
        assert selected==1
        send([2,82])
if __name__=='__main__':
    try:test()
    except Exception as exc:
        print('HOLD',type(exc).__name__,[f.lineno for f in traceback.extract_tb(exc.__traceback__) if f.filename==__file__],file=sys.stderr)
        raise SystemExit(1)
