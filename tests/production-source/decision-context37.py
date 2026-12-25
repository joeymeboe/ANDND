"""Rebuild the source interval, compare archived obligations and check sealed imports."""
from pathlib import Path
import sys,traceback,json
from collections import Counter
from itertools import product
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'private/campaigns/production-source'),str(root/'campaign/production-source'),str(root)]
import decision_context37 as C
import decision_cuts37 as compiler
from atlas import g,require

def verify():
    d=C.verified();require(d==compiler.build())
    rev=d['revision'];publisher=C.R.Editor(rev);reader=C.Source(rev);new=C.Source(rev)
    links=C.join()
    require(len(links)==6 and sum(len(v['entries'])for v in links.values())==7)
    require(not set(links)&{v['check']for v in d['held'].values()})
    require(Counter(v['lane']for v in d['held'].values())==dict(disputed=3,adjacent=1,modifier=1))
    obs={i:s for v in links.values()for i,s,_ in v['obligations']}
    require(Counter(obs.values())==dict(passed=18,denied=16))
    c=Counter()
    def deny(f,*a):
        try:f(*a)
        except ValueError:c['rejections']+=1;return
        raise AssertionError
    for group in {r['group']for r in d['rows'].values()}:
        raw=publisher.export('source',group)
        first=reader.bind(raw,'source',group);copy=new.bind(raw,'source',group)
        deny(reader.bind,raw,'story',group)
        deny(reader.bind,raw,'source',(group+1)%25)
        deny(reader.bind,raw+b' ','source',group)
        for t in first.offers():
            lane=t['lane'];terms=t['terms']
            for v in product([False,None,True],repeat=len(terms)):
                facts=dict(zip(terms,v));r=first.compare(t,facts)
                require(copy.compare(json.loads(g.encode(t)),facts)==r)
                if lane=='expiry-any':expected='expired' if True in v else 'pending' if None in v else 'continuing'
                elif v[0] is None:expected='pending'
                elif lane=='threshold':expected='other-threshold' if v[0] else 'base-reference'
                elif not v[0]:expected='unwritten'
                elif lane=='directive':expected='reading-trigger'
                else:expected='inspect'
                require(r['status']==expected and r['eligibility'] is r['decision'] is r['effect'] is None and not r['permissions'])
                c['branches']+=1
            deny(first.compare,t,{})
            deny(first.compare,t,{**facts,terms[0]:1})
            deny(first.compare,dict(t,permissions=['read']),facts)
            deny(first.compare,dict(t,lane='confirm'),facts)
            deny(first.compare,dict(t,entries=[]),facts)
    require(c['branches']==24)
    print('PASS',C.DIGEST,'7 more links across 6 cases and 34 previous obligations. 18 passes and 16 denials unchanged.')
    print('PASS 24 truth assignments reopened with',c['rejections'],'refusals. 18 of the 23 regional marker links now located.')
    print('HOLD 3 disputed readings, one adjacent check and one modifier outside the registered check. No grant, changed threshold or conclusion.')
if __name__=='__main__':
    try:verify()
    except Exception as e:
        print(type(e).__name__,[(t.name,t.lineno) for t in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
