"""Independent, offline revision and projection checks. Aggregates only."""
from pathlib import Path
from collections import Counter
import json,sys
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_views as v
from atlas import g,get,require,trusted,publish,ROLES

def run():
    obj=v.catalog()
    require(g.checksum(obj)==v.AUDIT)
    units={key:r for key,r in get('citations')['units'].items() if r['status']=='review-only'}
    groups={r['unit']:r['group'] for r in get('layout')['units']}
    require(set(groups)==set(units))
    markers=trusted('atlas-claims',v.CLAIMS)
    expectations={s['id']:s for s in markers['markers']}
    geo=trusted('atlas-positions',v.POSITIONS)
    require(len(obj['issues'])==1594 and all(s['unit'] in units and s['owner'] in ROLES for s in obj['issues']))
    refs={x['reference']:x['reason'] for x in obj['issues']}
    require(len(refs)==len(obj['issues']))
    backward={m:t for t,r in obj['targets'].items() for m in r['uses']}
    require(len(backward)==sum(len(r['uses']) for r in obj['targets'].values()))
    totals=Counter()
    for ident,m in obj['markers'].items():
        old=expectations.pop(ident)
        k=m['unit'];u=units[k]
        a,b=m['span']
        require(v.atlas.pin(u['text'][a:b])==m['pin'] and old['kind']==m['kind'])
        loc=geo['pages'][k]['spans'][m['position']]
        require(old['offset']==loc['offset'] and loc['kind']==m['kind'])
        if m['kind']=='dependency':
            if 'target' in m:
                target=backward.pop(ident)
                require(target==m['target']==old['target'] and ident not in refs)
                dest=obj['targets'][target]['unit']
                require(dest in units and dest==markers['dependencies'][target]['unit'])
                totals['links']+=1
                totals['crossGroup']+=groups[k]!=groups[dest]
            else:
                require(ident not in backward and refs[ident] in ('ambiguous-anchor','outside'))
                totals['held']+=1
                if not old['location']:
                    require(refs[ident]=='outside')
                    name=u['text'][old['offset']:old['end']].split()[-1]
                    sections=g.read(g.STAGE/'register.json')['sections'].values()
                    n,=[s['first'] for s in sections if s['section'].split(' · ')[0].casefold()==name.casefold()]
                    require(n not in {x['pdf'] for x in units.values()})
                    totals['recoveredOutside']+=1
        elif 'compare' in m:
            require(ident not in refs and set(m['compare'])=={'when','consequence'})
        else:require(ident in refs)
    require(not expectations and not backward and totals['recoveredOutside']==1)
    publish('atlas-audit',obj)
    raws={role:v.project(role) for role in ROLES}
    expected={'source':2526,'map':54,'rule':223,'story':2383,'encounter':172}
    for role in ROLES:
        raw=raws[role]
        result=v.accept(role,raw)
        require(not result['permissions'] and result['role']==role and result['format']==2)
        for field,roles in [('outcomes',{'source','story'}),('extras',{'rule','encounter','source'}),
                            ('ranges',{'rule','source'})]:
            require((field in result)==(role in roles))
        if role=='map':require('checks' not in result)
        if role=='encounter':require('markers' not in result)
        allowed={'map':{'dependency'},'encounter':set(),'rule':{'check','additional','range','table'},
            'story':{'dependency','outcome','when','consequence','condition','revelation','check','delayed'}}
        count=0
        for k,spans in result['coordinates'].items():
            for index,r in spans.items():
                require(r==geo['pages'][k]['spans'][int(index)] and r['state']=='located')
                require(role=='source' or role=='encounter' and r['kind'] in ('check','additional')
                        or r['kind'] in allowed.get(role,set()))
                count+=1
        require(count==expected[role])
        for t,x in result.get('targets',{}).items():
            require(set(x['uses'])=={name for name,y in result['markers'].items() if y.get('target')==t})
            if role=='map':require(x['kind'] in ('location','overland'))
            if role=='story':require(x['kind'] in ('chapter','appendix'))
        require(all(role=='source' or r['owner']==role for r in result['issues']))
        bad=[raws[other] for other in ROLES if role!=other]
        bad.extend([raw+b' ', raw[:-1], bytearray(raw), v.atlas.project(role)])
        for name,x in [('permissions',['play']),('role','player'),('format',1),('base','0'*64),
                       ('issues',[{}]),('extra',None)]:
            bad.append(g.encode(dict(result,**{name:x})))
        first=next(iter(next(iter(result['coordinates'].values())).values()))
        first['lines'][0][0]['pixels'][0]+=1
        bad.append(g.encode(result))
        for attempt in bad:
            try:v.accept(role,attempt)
            except ValueError:totals['refusals']+=1
            else:raise AssertionError
        totals['roles']+=1
    for role in ('phone','dm','player','game','../source',None,[],{}):
        try:v.project(role)
        except ValueError:totals['refusals']+=1
        else:raise AssertionError
    print('PASS',json.dumps(dict(totals,assigned=len(obj['issues']),permissions=0),sort_keys=True))

if __name__=='__main__':
    try:run()
    except Exception as exc:
        import traceback
        print('STOP',type(exc).__name__,[(f.name,f.lineno) for f in traceback.extract_tb(exc.__traceback__)],file=sys.stderr)
        sys.exit(1)
