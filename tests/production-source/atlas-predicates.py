"""Compare private predicate combinations against explicit trigger, veto and expiry cases."""
import itertools,json,sys,traceback
from pathlib import Path
from collections import Counter
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_predicates as P
from atlas import require,L
total=Counter()
def deny(fn,*args):
    try:fn(*args)
    except ValueError:total['refused']+=1;return
    raise AssertionError
def run():
    z=P.verified();base=P.checked()
    require(P.build()==z and len(z['overrides'])==1)
    u,_,_=L.inputs();sites=P.graph()['records']['sites'];rev=z['revision']
    cache={}
    deny(P.Interpreter,'story',rev,1)
    for sid,r in z['added'].items():
        m=sites[r['unit']]['group'];body=u[r['unit']]['text']
        if m not in cache:cache[m]=P.Interpreter('editor',rev,m)
        reader=cache[m];offer=reader.offer(sid)
        require(len(set(offer['terms']))==len(offer['terms']))
        ops=r['operators']
        for kind,cue in zip(ops,r['cues'],strict=True):
            word=body[cue['start']:cue['end']].lower()
            require(word==dict(positive='if',termination='until',necessary='only when',exception='unless',alternative='otherwise')[kind])
        total['markers']+=len(r['ids']);total['clauses']+=1;total['compound']+=len(ops)>1
        total['readTriggers']+=r['directive']
        for vs in itertools.product([True,False,None],repeat=len(offer['terms'])):
            facts=dict(zip(offer['terms'],vs))
            out=reader.decide(offer,facts)
            require(not out['permissions'])
            if None in vs:require(out['status']=='pending')
            else:
                tests=list(zip(ops,vs))
                expected=all((k=='positive' and v) or (k in ('exception','termination') and not v) for k,v in tests)
                if ops[0] in ('termination','necessary'):expected=False
                require((out['status'] in ['inspect','reading-trigger'])==expected)
                if r['directive']:require(out['comparison'] is None)
                if expected and not r['directive']:require(out['comparison']==r['consequence']['pin'])
                if not expected:require(out['comparison'] is None)
            require(reader.decide(offer,dict(reversed(list(facts.items()))))==out)
            total['comparisons']+=1
        deny(reader.decide,offer,{})
        deny(reader.decide,offer,{**facts,offer['terms'][0]:1})
        deny(reader.decide,{**offer,'receipt':'stale'},facts)
        deny(reader.decide,offer,{**facts,'extra':True})
    for ident,r in z['overrides'].items():
        q=base['rows'][ident]
        k=base['contexts'][q['context']]['unit'];p=r['evidence']
        require(u[k]['text'][p['start']:p['end']].casefold().split()==['only','if'])
        reader=P.Interpreter('editor',rev,sites[k]['group']);offer=reader.offer(ident)
        for value,status in [(False,'excluded'),(True,'further-requirements'),(None,'pending')]:
            d=reader.decide(offer,{offer['terms'][0]:value})
            require(d['status']==status and d['comparison'] is None)
            total['necessaryCorrection']+=1
    for i in z['held']:deny(reader.offer,i)
    require(total['markers']+len(z['held'])==886)
    print('PASS',json.dumps(dict(total,remaining=len(z['held']),prior=len(base['rows'])),sort_keys=True))
    print('No reading text disclosed, no inferred alternatives or grants.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
