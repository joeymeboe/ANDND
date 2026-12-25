"""Cross-check all conditional obligations, clauses, identity scope and holding behavior."""
import sys,json
from collections import Counter
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_conditions as clauses
from atlas_identities import graph
from atlas import L,g,require,trusted,pin
from atlas_ocr import seal
from atlas_positions import CLAIMS,CLAUSES
from atlas_lexicon import locate,lexicon
from atlas_review3 import stored

def audit():
    require(seal(clauses.FOLDER,'conditions.json',clauses.build())==clauses.CONDITIONS)
    data=clauses.checked()
    original=trusted('atlas-claims',CLAIMS)
    old=trusted('atlas-clauses',CLAUSES)
    earlier={x['marker']:x for x in old['branches']}
    units,layout,_=L.inputs()
    words=lexicon(units,layout)
    owners=graph()['records']['sites']
    groups={s['group'] for s in owners.values()}
    review=stored()
    contexts=data['contexts']
    lookup={k:c for c in contexts.values() for k in c['markers']}
    stats=Counter()
    def deny(fn,*args):
        try:fn(*args)
        except ValueError:stats['refusals']+=1
        else:raise AssertionError
    rev=data['revision']
    deny(clauses.Comparison,'play',rev,0)
    deny(clauses.Comparison,'editor','older',0)
    deny(clauses.Comparison,'editor',rev,True)
    deny(clauses.Comparison,'editor',rev,-1)
    readers={group:clauses.Comparison('editor',rev,group) for group in groups}
    seen=set()
    labels={'positive':('no-inference','inspect'),'exception':('inspect','exception'),
            'termination':('continuation','expiry'),'necessary':('excluded','further-requirements')}
    for m in original['markers']:
        k=m['unit'];s=units[k]['text'];a,b=m['span'];ident=m['id']
        record=lookup.pop(ident)
        require(record['sentence']==pin(s[a:b]) and record['source']==units[k]['pin'])
        require((a,b,k)==(record['start'],record['end'],record['unit']))
        if m['kind']!='condition':continue
        group=owners[k]['group']
        local=readers[group];other=readers[next(i for i in groups if i!=group)]
        deny(other.offer,ident)
        require(ident not in seen);seen.add(ident)
        if ident in data['holds']:
            deny(local.offer,ident)
            require(data['holds'][ident]['reason'] and ident not in data['rows'])
            stats['held']+=1
            continue
        row=data['rows'][ident]
        require(contexts[row['context']]==record and row['authority']=='compare-only')
        require(row['mode']==m['mode'] and row['checks']==m['related'])
        require(s[slice(*row['cue'])].lower()==clauses.OPERATOR[m['mode']])
        for key in ('whole','cause','effect'):
            part=row[key]
            start,stop=part['start'],part['end']
            require(a<=start<stop<=b and pin(s[start:stop])==part['pin'])
            require(locate(words[k],start,stop)==part['proof'])
            j,t=part['proof']['indices']
            require(not any(j<=i<t for i,_ in review['pages'][k]['exceptions']))
        cause=row['cause'];effect=row['effect']
        require(cause['start']>=m['end'] and (effect['end']<=m['offset'] or effect['start']>=cause['end']))
        if ident in earlier:
            for name,side in [('cause','when'),('effect','consequence')]:
                base=earlier[ident][side]['span']
                require(base[0]<=row[name]['start']<row[name]['end']<=base[1])
            stats['reconfirmed']+=1
        else:stats['additional']+=1
        if row['joins']:stats['wholeComposite']+=1
        if row['unlinked']:stats['blockedReference']+=1
        ticket=local.offer(ident)
        require(ticket['proposition']==cause['pin'])
        for value in (True,False,None):
            observed=local.compare(ticket,value)
            target='pending' if value is None else 'unresolved-reference' if row['unlinked'] else labels[row['mode']][value]
            require(observed==dict(status=target,comparison=effect['pin'] if target=='inspect' else None,permissions=[]))
            stats['comparisons']+=1
        for key in ('marker','receipt','proposition','actor','approved','conditionPart'):
            deny(local.compare,dict(ticket,**{key:'other'}),True)
        for value in (0,1,'unknown',[],{},[True]):deny(local.compare,ticket,value)
        deny(other.compare,ticket,True)
        stats[row['mode']]+=1
    require(len(seen)==1135 and not lookup and not data['permissions'])
    require(seen==data['rows'].keys()|data['holds'].keys())
    require(len(data['rows'])==249 and stats['additional']==131 and stats['reconfirmed']==118)
    print('PASS',json.dumps(dict(stats,groups=len(groups),allContexts=len(contexts),prior=len(earlier),
          conditions=len(seen),current=len(data['rows']),production=0),sort_keys=True))
    print('PASS private comparisons only',clauses.CONDITIONS)
if __name__=='__main__':
    try:audit()
    except Exception as e:
        import traceback
        print('STOP',type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
