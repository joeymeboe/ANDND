"""Independent clause truth tables, historical issue counts and refusal checks. Aggregates only."""
from pathlib import Path
from collections import Counter
from itertools import product
from runpy import run_path
import json,sys,traceback
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root/'private/campaigns/production-source'),str(root)]
import optical_review37 as O
import optical_cuts37 as F
import atlas_verdict as V
from atlas import g,require,L,pin
base=run_path(str(Path(__file__).with_name('atlas-review36.py')))['compare']

def expected(mode,v):
    def yes(x):return {True:'inspect',False:'unwritten',None:'pending'}[x]
    def needs(x):return {True:'other-requirements',False:'excluded',None:'pending'}[x]
    if mode=='necessary-exclusion':
        return ['excluded' if v[1] or v[0] is False else 'pending' if None in v else 'other-requirements']
    if mode=='qualified':return [yes(v[0]),'unwritten' if False in v else 'pending' if None in v else 'inspect']
    if mode=='qualified-necessary':return [yes(v[0]),needs(v[1]) if v[0] else yes(v[0])]
    if mode=='necessary-else':return ['alternative-review' if v[0] is False else needs(v[0])]
    if mode=='independent':return list(map(yes,v))
    if mode=='necessary-any':return ['other-requirements' if any(v) else 'excluded' if v.count(False)==2 else 'pending']
    if mode=='either-until':
        if v[0] or v[1]:return [{True:'expired',False:'inspect',None:'pending'}[v[-1]]]
        return ['pending' if None in v[:2] else 'unwritten']
    if mode=='modifier':return [{True:'modifier-only',False:'suppressed',None:'pending'}[v[0]]]
    if mode=='instruction':return [{True:'reading-trigger',False:'unwritten',None:'pending'}[v[0]]]
    return [base(mode,v)]

def main():
    units,l,_=L.inputs();rev=l['revision'];src=O.verified()
    require(F.build()==src)
    a=O.Reader(rev);b=O.Reader(rev);parent=O.R.Editor(rev)
    sheet=O.balance(rev);require(a.balance()==sheet)
    tally=Counter();reasons=Counter();kinds=Counter()
    def deny(f,*args):
        try:f(*args)
        except ValueError:tally['refusals']+=1;return
        raise AssertionError
    deny(O.balance,'old')
    cases={};pending=set();protected=set()
    for row in V.outcomes.verified()['records']:
        protected.update(g.checksum(['cue-condition',row['unit'],m['id']]) for m in row['held'])
    for c in src['rows'].values():
        if c['status']!='bounded':
            pending.update(c['markers']);continue
        for part in [c['whole'],*c['terms'],*c['parts'],*c['cues']]:
            require(part['pin']==pin(units[c['unit']]['text'][part['start']:part['end']]) and part['proof']['allOptical'])
        require(protected.isdisjoint(c['markers']))
        cases[frozenset(c['markers'])]=c
    require(len(cases)==27 and len(pending)==375)
    prior=None
    for k,group in sheet['groups'].items():
        n=int(k);raw=parent.export('source',n);old=json.loads(raw)
        x=a.bind(raw,'source',n);y=b.bind(raw,'source',n)
        require(x.report()==y.report()==group and x.offers()==y.offers())
        deny(a.bind,raw,'story',n);deny(a.bind,raw+b' ','source',n);deny(a.bind,raw,'source',(n+1)%25)
        require(group['original']==old['original'] and group['parent']==g.checksum(old))
        require(group['writer'] is None and not group['permissions'] and group['counts']['without']>0)
        tally.update(group['counts']);tally['groups']+=1
        tally['openGroups']+=bool(group['counts']['heldConditions'])
        by={r['token']:r for r in old['issues']};mapping={}
        for key,item in group['issues'].items():
            t=item['token'];mapping[t]=key;v=by.pop(t)
            require((item['state'],item['receipt'],item['earlier'],item['owner'])==
                    (v['state'],v['receipt'],v['evidence'],v['owner']) and not item['permissions'])
            if item['related']:
                require(key in (O.D.verified()['rows'] if item['kind']=='cue-delayed' else O.W.verified()['cues']))
                require(not item['decision'] and not item['comparison'])
            if item['decision']:tally['decisionLinks']+=1;tally['freshDecisions']+=not item['earlier']
            if item['need']:
                pending.remove(key);reasons[item['need']['reason']]+=1
                deny(x.compare,dict(proof=item['need']['receipt']),{})
            if item['state']=='withheld' and not (item['earlier'] or item['comparison'] or item['decision']):
                kinds[item['kind']]+=1
        require(not by)
        for offer in x.offers():
            row=cases.pop(frozenset(mapping[t]for t in offer['entries']))
            require(row['mode']==offer['mode'] and len(row['terms'])==len(offer['terms']))
            require(len(row['parts'])==len(offer['parts']) and not offer['permissions'])
            if offer['companion']:
                require(mapping[offer['companion']]==row['companion']['entry'])
                tally['qualifications']+=1
            tally['bounded']+=1;tally['added']+=len(offer['entries'])
            for v in product((False,None,True),repeat=len(offer['terms'])):
                facts=dict(zip(offer['terms'],v));actual=x.compare(offer,facts)
                require(actual==y.compare(offer,facts) and actual['status']==expected(offer['mode'],v))
                require(not actual['permissions'] and all(actual[q] is None for q in ('writer','effect','activation','eligibility')))
                tally['replays']+=1
            if prior:deny(prior.compare,offer,facts)
            deny(y.compare,dict(offer,permissions=['read']),facts);deny(y.compare,dict(offer,entries=[]),facts)
            deny(y.compare,dict(offer,parts=[]),facts);deny(y.compare,offer,dict(facts,added=None))
            if facts:
                deny(y.compare,offer,{})
                for bad in (1,'True',[]):deny(y.compare,offer,{**facts,offer['terms'][0]:bad})
        prior=x
    require(not cases and not pending and sum(kinds.values())==1437 and len(reasons)==11)
    require([tally[k]for k in ('issues','unchanged','supplemented','without','related','decisionLinks',
            'freshDecisions','openGroups','groups','added','qualifications')]==[2313,226,650,1437,73,7,4,21,25,36,4])
    print('PASS',O.BALANCE,json.dumps(tally,sort_keys=True))
    print('HOLD by missing evidence',json.dumps(reasons,sort_keys=True))
    print('HOLD without supplementary comparison',json.dumps(kinds,sort_keys=True))
    print('Source only. No changes to effect, eligibility, audience, map or travel authority.')
if __name__=='__main__':
    try:main()
    except Exception as ex:
        print('Check failed',type(ex).__name__,[(s.name,s.lineno)for s in traceback.extract_tb(ex.__traceback__)])
        raise SystemExit(1)
