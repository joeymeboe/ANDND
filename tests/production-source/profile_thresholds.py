"""Local verification only. Emit aggregate counts even on failure."""
from pathlib import Path
from copy import deepcopy
import sys
import json
import re
import argparse

ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT),str(ROOT/'campaign/production-source')]
import profile_thresholds as model
from profile_thresholds import A,V,g,require

def run():
    role='rule'
    before=V.project(role)
    summary=model.audit()
    require(summary==dict(held=10,outsideProfile=1,missingAbility=2,linked=7,printedModifiers=6,
                          recomputedModifiers=1,explicitBonuses=4,sourcePages=8,verifiedLines=43,
                          roleChanges=0,runtimeGrants=0))
    cast=A.trusted('roster-v2',model.ROSTER)['profiles']
    claims=A.trusted('atlas-claims',V.CLAIMS)['extras']
    citations=A.get('citations')['units']
    tables=A.trusted('atlas-tables',V.TABLES)['sections']
    refusals=0
    def deny(fn):
        nonlocal refusals
        try:
            fn()
        except (ValueError,KeyError):
            refusals+=1
            return
        raise ValueError('False attribution accepted')
    complete=0
    for q in claims:
        if q['family']!='profile':continue
        section,=[v for v in tables if v['unit']==q['unit']]
        row,=[r for r in section['difficulties'] if r['offset']==q['offset']]
        unit=citations[q['unit']]
        def evaluate(cue=q,table=row,profiles=cast,source=unit):
            return model.locate(source,cue,table,profiles)[0]
        deny(lambda:evaluate(cue={**q,'state':'check-only'}))
        deny(lambda:evaluate(cue={**q,'dc':q['dc']+1}))
        deny(lambda:evaluate(cue={**q,'offset':q['offset']+1}))
        deny(lambda:evaluate(table={**row,'indices':[]}))
        out=evaluate()
        if isinstance(out,str):
            require(out in ('owner','attribute'))
            continue
        # Independently identify a unique heading with the canonical profile
        # start. Do not reassign an orphan threshold to a nearby page.
        same=[r for r in cast if r['unit']==unit['id'] and r['evidence']['start']<=q['offset']]
        target=max(same,key=lambda r:r['evidence']['start'])
        require(target['id']==out['owner'])
        text=unit['text']
        head=text[target['evidence']['start']:q['offset']]
        ability=head.split('ability is ')[-1].split(' (spell save ')[0]
        field,=[x for x in target['scores'] if x['ability']==ability[:3].lower()]
        require(field['score']==out['score'])
        raw=head.split('Challenge ')[-1].split(' ')[0]
        rank=1 if raw in ('1/2','1/4','1/8') else int(raw)
        # Fixed proficiency bands, independent of the division in the compiler.
        training=next(bonus for cap,bonus in [(4,2),(8,3),(12,4),(16,5),(20,6),(24,7),(28,8),(30,9)] if rank<=cap)
        expected=out['score']//2-5+training
        require(out['dc']==q['dc']==expected+8 and out['expected']==expected)
        if out['explicit']:
            require(text[row['end']:].startswith(', +'+str(expected)+' to hit with spell attacks'))
        require(evaluate(profiles=[])=='owner')
        require(evaluate(profiles=[target,target])=='owner')
        for name in ('score','modifier','printed'):
            wrong=deepcopy(target)
            slot=next(t for t in wrong['scores'] if t['ability']==field['ability'])
            slot[name]=not slot[name] if name=='printed' else slot[name]+1
            deny(lambda:evaluate(profiles=[wrong]))
        deny(lambda:evaluate(source={**unit,'approval':'approved'}))
        deny(lambda:evaluate(source={**unit,'status':'withheld'}))
        complete+=1
    require(complete==summary['linked'] and before==V.project(role))
    projection=V.accept(role,before)
    forged=deepcopy(projection)
    forged['issues']=[r for r in projection['issues'] if r['reason']!='unknown-threshold']
    deny(lambda:V.accept(role,g.encode(forged)))
    require(not projection['permissions'])
    summary.update(independentComparisons=complete,refusals=refusals,ownerAmbiguitiesRejected=complete)
    return summary

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--evidence',action='store_true')
    options=parser.parse_args()
    try:
        stats=run()
        require(all(re.fullmatch('[A-Za-z]+',k) and type(x) is int for k,x in stats.items()))
        if options.evidence:
            path=ROOT/'evidence/production/21/profile-thresholds.log'
            require(not path.is_symlink())
            path.write_text(json.dumps(stats,sort_keys=True,indent=2)+'\n')
        print('PASS',json.dumps(stats,sort_keys=True))
    except Exception as exc:
        import traceback
        lines=[f.lineno for f in traceback.extract_tb(exc.__traceback__) if Path(f.filename).name=='profile_thresholds.py']
        raise SystemExit('Profile verification failed at '+' '.join(map(str,lines)))
