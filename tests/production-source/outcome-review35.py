"""Compare source-only decisions on a fresh editor with no authoring or game writes."""
from collections import Counter
from itertools import product
from pathlib import Path
import json,sys,traceback
sys.path[:0]=[str(Path(__file__).resolve().parents[2]/'campaign/production-source')]
import outcome_review35 as O
from atlas import g,require

def check(lane,v):
    if lane=='alternatives':
        # Independent, exhaustive three-way truth table, including either false conjunct.
        rows={(False,False):'unwritten',(False,True):'second',(True,False):'first',(True,True):'conflict'}
        a,b,c=v
        if b is False or c is False:return rows.get((a,False),'pending')
        return rows.get((a,True),'pending') if b is c is True else 'pending'
    if v[0] is None:return 'pending'
    return dict(expiry=['continuing','expired'],instruction=['unwritten','reading-trigger'],
                condition=['unwritten','inspect'])[lane][int(v[0])]

def main():
    d=O.verified();require(d==O.build())
    rev=d['revision'];head=g.checksum(['synthetic',0])
    sender=O.T.J.Editor(rev);view=O.Source(rev);reopen=O.Source(rev)
    counts=Counter()
    def deny(f,*args):
        try:f(*args)
        except ValueError:counts['denied']+=1;return
        raise AssertionError
    deny(O.Source,'other')
    for n in {r['group'] for r in d['joins'].values()}|{d['group']}:
        raw=sender.export('source',n)
        local=view.bind(raw,'source',n,head)
        other=reopen.bind(raw,'source',n,head)
        later=reopen.bind(raw,'source',n,g.checksum(['synthetic',1]))
        for role in ('story','map','rule','actor'):deny(view.bind,raw,role,n,head)
        deny(view.bind,raw+b' ','source',n,head)
        deny(view.bind,raw,'source',(n+1)%25,head)
        deny(view.bind,raw,'source',n,'other')
        for t in local.offers():
            lane=t['lane'];keys=t['terms']
            for inputs in product([False,True,None],repeat=len(keys)):
                facts=dict(zip(keys,inputs));r=local.evaluate(t,facts)
                require(r['status']==check(lane,inputs) and r['priority'] is None and r['activation'] is None)
                require(not r['permissions'] and not r['results'])
                require(other.evaluate(json.loads(g.encode(t)),facts)==r)
                counts[lane]+=1
                if lane=='alternatives':counts[r['status']]+=1
            deny(later.evaluate,t,facts)
            deny(local.evaluate,t,{})
            deny(local.evaluate,t,dict(facts,unknown=False))
            deny(local.evaluate,t,{**facts,keys[0]:1})
            deny(local.evaluate,dict(t,permissions=['reveal']),facts)
            deny(local.evaluate,dict(t,terms=[]),facts)
            deny(local.evaluate,dict(t,lane='activate'),facts)
    require([counts[lane] for lane in ('condition','expiry','instruction','alternatives','conflict')]==[9,3,3,27,1])
    print('PASS',O.DIGEST,'3 condition joins and 16 closing contexts. Two matched headings, an expiry and an instruction.')
    print('PASS 42 restored comparisons, including 27 alternatives and an unresolved conflict.',counts['denied'],'refusals.')
    print('HOLD 10 condition markers still lack a full reading. No activation, priority, audience, ending or disclosure.')
if __name__=='__main__':
    try:main()
    except Exception as e:
        print(type(e).__name__,[(t.name,t.lineno) for t in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
