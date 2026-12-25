"""Compare #25’s exact archived observations to #19’s independent editor readings."""
from collections import Counter
from pathlib import Path
import json
import sys
import traceback

root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root)]
import seam_review_cases as s


def run():
    if not __debug__:raise RuntimeError()
    review=s.Supplement()
    assert review.revision=='7bfad34cf83af514cbc21de7744f871ffb0970dc354ebc55ca2a2d664e9717fb'
    matrix,coverage=s.prior()
    rows=matrix['rows']
    assert Counter(review.status.values())==dict(passed=630,denied=452,unresolved=284)
    mut=Counter()
    def deny(category,fun,*args):
        try:
            fun(*args)
        except ValueError:
            mut[category]+=1
        else:
            raise AssertionError()
    def safe(k,response):
        assert set(response)=={'authority','comparison','permissions','effect','disposition','status'}
        assert response['permissions']==[] and response['effect'] is None
        assert response['authority']=='comparison-only' and response['disposition']==coverage['observations'][k]

    book=s.book.read()
    conditions={c['marker']:k for k,v in book['rows'].items() for c in v['conditions'] if c['role']=='unresolved'}
    prior={i for r in s.P.verified()['added'].values() for i in r['ids']}
    by_id={v['marker']:v for v in review.contexts.values()}
    assert len(conditions)==23 and set(conditions)-by_id.keys()==review.outstanding
    assert len(review.outstanding)==17 and len(prior&conditions.keys())==1
    assert Counter((v['kind'],v['role']) for v in by_id.values())=={
        ('wrapped','result'):2,('heading','predicate'):2,('heading','result'):1,('prior','predicate'):1}
    regional=s.trusted('regions-v2',s.book.REGIONS)
    claims=s.trusted('atlas-claims',s.P.CLAIMS)
    marks={m['id']:m for m in claims['markers']}
    decisions={q['id']:q for q in regional['tests']}
    # Select scope by original decision ID, not the supplement's via labels.
    groups={conditions[i] for i,v in by_id.items() if i not in prior}
    revised={k for k,x in rows.items() if x['kind'] in ('verdict','opt-out','missing-term') and x['key'][0] in groups}
    assert revised=={k for k,r in review.contexts.items() if r['kind']!='prior'}
    assert Counter(rows[k]['kind'] for k in revised)=={'verdict':10,'opt-out':5,'missing-term':16}
    assert len(review.contexts)==39
    # Compare through each owner's original editor offer, not a reparse.
    curator=s.D.B.Curator(review.version);add=s.D.Supplement(review.version)
    readers={'heading':s.headings.Reader(review.version),'wrapped':s.wrapped.Reader(review.version)}
    expected={}
    for i,v in by_id.items():
        q=decisions[conditions[i]];rule=v['rule']
        deny('source',s.context_role,rule,{**q,'unit':''},marks[i])
        deny('source',s.context_role,rule,{**q,'end':rule['complete']['end']+1,
             'evidence':dict(q['evidence'],end=rule['complete']['end']+1)},marks[i])
        deny('source',s.context_role,{**rule,'otherwise':{'foreign':True}},q,marks[i])
        deny('source',s.context_role,rule,q,{**marks[i],'related':[]})
        if v['kind']=='prior':continue
        role='story';group=rule['group']
        base=curator.export(role,group)
        changes=add.export(base,role,group)
        edition=readers[v['kind']].bind(role,group,base,changes)
        token=s.g.checksum([s.D.B.BUNDLE,review.version,role,group,v['entry']])
        offer,=[a for a in edition.offers() if a['entries']==[token]]
        term,=offer['terms']
        for value in (False,True,None):
            response=edition.decide(offer,{term:value})
            expected[i,value]=(response['status'],response['comparison'] is not None)
    context=Counter()
    for k,v in review.contexts.items():
        ticket=review.ticket(k)
        deny('type',review.compare,ticket,1)
        deny('type',review.compare,ticket,review.observed(k))
        deny('scope',review.compare,dict(ticket,permissions=['write']),True)
        deny('scope',review.compare,dict(ticket,key=next(j for j in revised if j!=k)),None)
        for value in [None,False,True]:
            result=review.compare(ticket,value)
            safe(k,result)
            assert review.compare(json.loads(json.dumps(ticket)),value)==result
            status=result['status']
            assert status==('pending' if value is None else 'unwritten' if not value else
                            'reading-trigger' if v['rule']['directive'] else 'inspect')
            assert bool(result['comparison'])==(status=='inspect')
            if k in revised:
                assert (status,bool(result['comparison']))==expected[v['marker'],value]
                context[status]+=1
    assert context==dict(pending=31,unwritten=31,inspect=21,**{'reading-trigger':10})
    # Independent join from a regional marker's unit and exact interval.
    markers={(v['unit'],v['offset'],v['end']):i for i,v in marks.items() if v['kind']=='outcome'}
    outcomes={v['id']:v for v in s.directions.outcomes.verified()['verdicts']}
    changes=s.directions.verified()['rows']
    observations=Counter();subjects=set();linked=[];later=Counter()
    for cue in regional['obligations']:
        k=s.seal(['cue',cue['id']])
        if cue['kind']!='outcome':
            deny('delay',review.ticket,k)
            continue
        i=markers[cue['unit'],cue['evidence']['start'],cue['evidence']['end']]
        direction=review.cues[k]
        if i in changes:
            new=changes[i]
            later[new['mode']]+=1
            decision=new.get('decision')
            if decision:
                q=decisions[decision]
                deny('source',s.attachment,q,cue,{**new,'passes':not new['passes']})
                deny('source',s.attachment,q,cue,{**new,'record':''})
                deny('source',s.attachment,q,cue,{**new,'permissions':['write']})
                deny('source',s.attachment,q,cue,{**new,'threshold':dict(new['threshold'],end=q['end']-1)})
        else:
            b=outcomes[i]['binding']
            decision=b['decision'] if b['stage']!='repeat' else None
        if not decision:
            assert direction['links']==[]
            deny('separate',review.ticket,k)
            continue
        subjects.add(decision)
        ticket=review.ticket(k)
        deny('type',review.compare,ticket,True)
        deny('type',review.compare,ticket,direction['dc'])
        deny('scope',review.compare,ticket,review.observed(next(j for j in revised if rows[j]['key'][0]!=decision)))
        deny('scope',review.compare,dict(ticket,receipt=''),None)
        for j,row in rows.items():
            if row['kind'] not in ('verdict','opt-out','missing-term') or row['key'][0]!=decision:continue
            proof=review.observed(j)
            response=review.compare(ticket,proof)
            safe(k,response)
            assert response['disposition']=='unresolved'
            if row['kind']=='verdict':
                matches=row['key'][-1] is (cue['direction']=='pass')
                status='match' if matches else 'opposite'
            else:
                status='no-verdict'
            assert response['status']==status and bool(response['comparison'])==(status=='match')
            if status=='match':linked.append(j)
            observations[status]+=1
            deny('scope',review.compare,ticket,{**proof,'effect':True})
            deny('scope',review.compare,ticket,{**proof,'proof':''})
    assert observations=={'match':26,'opposite':26,'no-verdict':96}
    assert later==dict(compact=1,extra=1,regional=1)
    assert len(set(linked))==len(linked)==26 and len(subjects)==12
    assert not (set(linked)&set(review.contexts))
    for k,row in rows.items():
        if row['kind'] in ('held-clause','hypothesis','unsupported','condition','missing-condition'):
            deny('unrelated',review.ticket,k)
        if row['gap']:deny('authority',review.observed,k)
    assert coverage['observations']==review.status and matrix['rows']==review.rows
    print('PASS review',review.revision)
    print('PASS 23 previously unlocated check contexts. 1 earlier reading, 5 new (2 predicate, 3 result), 17 pending.')
    print('PASS 31 existing obligations (10 verdicts, 5 declines, 16 missing terms). Editor comparisons',json.dumps(context,sort_keys=True))
    print('PASS 25 outcome cues. 22 primary directions on 12 checks, 1 later-stage and 2 independent samples excluded.')
    print('PASS directional joins',json.dumps(observations,sort_keys=True))
    print('PASS',sum(mut.values()),'refusals',json.dumps(mut,sort_keys=True))
    print('HOLD original 1366 obligations unchanged. 630 passed, 452 denied, 284 unresolved. Zero grants or applied consequences.')

if __name__=='__main__':
    try:
        run()
    except Exception as exc:
        print('STOP',type(exc).__name__,[f.lineno for f in traceback.extract_tb(exc.__traceback__)])
        sys.exit(1)
