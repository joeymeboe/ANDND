"""Rebuild new cuts, then cross-check all changed reader contracts. Redacted output only."""
from pathlib import Path
from itertools import product
from collections import Counter
from runpy import run_path
import sys,traceback,json
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root/'private/campaigns/production-source'),str(root)]
import atlas_review36 as G
import scope_followup36 as F
from atlas import L,g,pin,require
reference=run_path(str(Path(__file__).with_name('condition-batches35.py')))['reference']

def compare(mode,v):
    if mode=='lexical':require(not v);return 'no-branch'
    if mode=='fallback':return {None:'pending',True:'primary',False:'alternative-review'}[v[0]]
    if mode=='while-any':
        if v[0] is not True:return 'unwritten' if v[0] is False else 'pending'
        if v[1] or v[2]:return 'expired'
        return 'pending' if None in v else 'inspect'
    return reference(mode,v)

def main():
    d=G.additional();require(F.build()==d)
    units,l,_=L.inputs();rev=l['revision']
    tally=Counter();types=Counter();counts=Counter();left=Counter()
    for r in d['rows'].values():
        text=units[r['unit']]['text']
        for span in [*r['terms'],*r['cues'],r['consequence'],r['complete']]:
            require(span['pin']==pin(text[span['start']:span['end']]))
        require(all(not v.get('missing') for v in r['terms']+r['cues']))
        require(not r['permissions'] and len(r['cues'])==len(r['prior']))
        tally['fresh']+=len(r['prior'])
        tally['effectHolds']+=bool(r['consequence'].get('missing'))
    require(len(d['rows'])==83 and tally['fresh']==98 and len(d['held'])==351)
    for r in d['held'].values():left[r['group']]+=len(r['prior'])
    require(sum(left.values())==415 and len(left)==21)
    def deny(f,*a):
        try:f(*a)
        except ValueError:tally['refusals']+=1;return
        raise AssertionError
    deny(G.Editor,'other')
    a=G.Editor(rev);b=G.Editor(rev);parent=G.J.Editor(rev)
    seen=set();groups=G.J.E.B.verified()['groups'];intro=G.I.verified()['group']
    for key,group in groups.items():
        n=int(key);address=[G.J.E.B.BUNDLE,rev,'source',n]
        kinds={g.checksum([*address,r['id']]):r['kind'] for r in group['records']}
        for role in G.J.E.B.ROLES:
            raw=a.export(role,n);before=parent.export(role,n)
            prior=json.loads(before);doc=b.restore(raw,role,n)
            require(doc['parent']==g.checksum(prior) and doc['original']==prior['original'])
            require(not doc['permissions'] and doc['authority']=='reference-only' and doc['edition']==G.EDITION)
            deny(b.restore,before,role,n)
            deny(b.restore,raw,role,(n+1)%25)
            deny(b.restore,raw+b' ',role,n)
            deny(b.restore,raw,'story' if role=='source' else 'source',n)
            tally['views']+=1
            for x,y in zip(doc['issues'],prior['issues'],strict=True):
                require(all(x[k]==y[k]for k in ('token','issue','state','permissions','owner')))
                require(x['receipt']!=y['receipt'] and not x['permissions'])
                earlier=len(y['evidence']);current=len(x['evidence'])
                require(x['evidence'][:earlier]==y['evidence'])
                if role!='source':
                    require(current==earlier);continue
                require(current-earlier in (0,1))
                k=kinds[x['token']];tally['issues']+=1
                if current>earlier:
                    require(x['state']=='withheld' and k in ('cue-condition','cue-dependency'))
                    tally['overlap']+=bool(earlier)
                    types[k]+=1
                    if n==intro:tally['intro'+k]+=1
                if current:tally['supplemented']+=1
                elif x['state']=='withheld':
                    counts[n]+=1;tally['without']+=1
                    if k=='cue-condition':left[n]-=1
                else:tally['unchanged']+=1
            if role!='source':
                require(not doc['clauses']);deny(b.bind,raw,role,n);continue
            clauses=a.bind(raw,role,n);copy=b.bind(raw,role,n)
            for t in clauses.offers():
                require(not t['permissions'] and seen.isdisjoint(t['entries']));seen.update(t['entries'])
                keys=t['terms']
                for v in product([None,True,False],repeat=len(keys)):
                    facts=dict(zip(keys,v));result=clauses.compare(t,facts)
                    require(result['status']==compare(t['mode'],v) and result['scope']==t['scope'])
                    require(not result['permissions'] and result['effect'] is None and result['activation'] is None)
                    require(copy.compare(json.loads(g.encode(t)),facts)==result)
                    tally['decisions']+=1
                deny(copy.compare,dict(t,permissions=['reveal']),facts)
                deny(copy.compare,dict(t,scope='approved'),facts)
                deny(copy.compare,dict(t,entries=[]),facts)
                deny(copy.compare,t,dict(facts,other=False))
                if keys:deny(copy.compare,t,{**facts,keys[0]:1})
    require(types=={'cue-condition':247,'cue-dependency':6} and len(seen)==247 and not any(left.values()))
    require(tally['supplemented']==610 and tally['issues']==2313 and tally['overlap']==1 and len(counts)==25)
    require(tally['introcue-condition']==35 and tally['introcue-dependency']==6)
    print('PASS',G.EDITION,'exact condition, dependency and reader receipts.')
    print('PASS',json.dumps(dict(tally),sort_keys=True))
    print('HOLD 415 marks in 21 groups lack a complete comparison. All 25 groups have unresolved claims. Source role only. No action, audience, disclosure, cell or travel grants.')
if __name__=='__main__':
    try:main()
    except Exception as e:
        print(type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
