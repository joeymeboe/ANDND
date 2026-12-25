"""Independent boundary cases for restricted result evidence, with no private text in output."""
import sys,traceback,json
from pathlib import Path
from collections import Counter
from itertools import product
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root/'private/campaigns/production-source'),str(root)]
import ending_review38 as E
import ending_cases38 as F
from atlas import require,g
def test():
    doc=E.verified();require(F.build()==doc);rev=doc['revision']
    old=E.H.O.verified()['records'];counts=Counter()
    missing={g.checksum(['cue-condition',r['unit'],m['id']])for r in old for m in r['held']}
    a=E.Review(rev);b=E.Review(rev)
    open_markers={k for x in a.outstanding().values()for k in x}
    require(len(open_markers)==365 and len(missing & open_markers)==8 and a.outstanding()==b.outstanding())
    t,=[c['fixed']['ticks']for r in old if r['id'] in doc['rows'] and doc['rows'][r['id']]['complete'] for c in r['clocks']]
    parent=E.W.O.R.Editor(rev);now=g.checksum(['test',2]);other=g.checksum(['test',3])
    def deny(fn,*args):
        try:fn(*args)
        except ValueError:counts['denied']+=1;return
        raise AssertionError
    for group in {v['group']for v in doc['rows'].values()}:
        raw=parent.export('source',group)
        x=a.bind(raw,'source',group,now);y=b.bind(raw,'source',group,now);stale=b.bind(raw,'source',group,other)
        deny(a.bind,raw,'story',group,now);deny(a.bind,raw+b' ','source',group,now)
        deny(a.bind,raw,'source',(group+1)%25,now)
        for offer in x.offers():
            counts['cases']+=1;mode=offer['mode']
            require(offer['complete']==(mode=='repeat-or-expiry'))
            for values in product((True,False,None),repeat=len(offer['terms'])):
                facts=dict(zip(offer['terms'],values))
                def check(expected,obs=None):
                    r=x.compare(now,offer,facts,obs)
                    require(r==y.compare(now,offer,facts,obs) and r['status']==expected)
                    require(not r['audience'] and not r['permissions'] and
                        all(r[k] is None for k in ('activation','priority','eligibility','ending','writer')))
                    counts['restored']+=1
                if mode=='repeat-or-expiry':
                    for seconds in (None,t-1,t,t+1):
                        for seen,answer in ((False,None),(None,None),(True,None),(True,'decline'),(True,'fail'),(True,'pass')):
                            if seconds in (t,t+1) or answer=='pass' or True in values:expected='stop-reference'
                            elif seen is None or (seen and not answer) or seconds is None or None in values:expected='pending'
                            else:expected='continuation-reference'
                            check(expected,dict(elapsed=seconds,observed=seen,answer=answer))
                elif mode=='predicate-only':
                    check('predicate-reference' if all(values) else 'inapplicable' if values.count(False) else 'pending')
                else:
                    check('stop-reference' if values.count(True) else 'incomplete' if values.count(False)==len(values) else 'pending')
            obs=dict(elapsed=0,observed=False,answer=None) if offer['complete'] else None
            deny(y.compare,other,offer,facts,obs);deny(stale.compare,other,offer,facts,obs)
            deny(y.compare,now,dict(offer,complete=not offer['complete']),facts,obs)
            deny(y.compare,now,offer,{k:1 for k in facts},obs);deny(y.compare,now,offer,dict(facts,priority=1),obs)
            if obs:
                for change in (dict(answer='pass'),dict(elapsed=-1),dict(elapsed=False),dict(elapsed=2**53),
                               dict(elapsed=1.5),dict(observed=1),dict(eligible=True),dict(observed=True,answer='write')):
                    deny(y.compare,now,offer,facts,obs|change)
            else:deny(y.compare,now,offer,facts,dict(answer='pass'))
    require(counts['cases']==4 and counts['restored']==669)
    print('PASS',E.DIGEST,json.dumps(counts,sort_keys=True))
    print('HOLD 8 outcome condition markers. 365 guide condition markers in',sum(bool(x)for x in a.outstanding().values()),
          'groups. One complete local condition pair, three partial comparisons. No activated conclusions or write permissions.')
if __name__=='__main__':
    try:test()
    except Exception as ex:
        print('Failure',type(ex).__name__,[(s.name,s.lineno)for s in traceback.extract_tb(ex.__traceback__)])
        raise SystemExit(1)
