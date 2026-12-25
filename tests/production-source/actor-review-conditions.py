"""Compare only the residual unknown subjects and require all 34 conditions to stay held."""
from pathlib import Path
from collections import Counter
import json,sys,traceback
ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT),str(ROOT/'campaign/production-source')]
import actor_review_conditions as C
from actor_review_conditions import g,require

def test():
    packet=C.verified()
    require(packet==C.build() and not packet['permissions'])
    candidates={k for k,v in C.P.verified()['held'].items() if v['reason']=='unknown-subject'}
    prior=set(C.X.verified()['rows'])&candidates
    require(candidates-prior==set(packet['held']) and len(prior)==4)
    counts=Counter(previousOverlaps=len(prior),conditionsHeld=len(packet['held']),conditionsResolved=0,permissions=0)
    def deny(fn):
        try:fn()
        except ValueError:counts['refusals']+=1
        else:raise AssertionError()
    us,layout,_=C.L.inputs()
    earlier=C.bound('actor-variants',C.actors.VARIANTS)
    for marker,row in packet['partial'].items():
        v=earlier['rows'][row['mention']]
        require(v['reference']==row['identity'] and v['scope']=='earlier' and v['basis']==row['site'])
        require(marker not in prior and row['other'] is row['termination'] is None)
        data=us[row['unit']]['text']
        whole,start,name,rest,gate,tail=row['proofs']
        for p in row['proofs']:
            require(C.P.pin(data[p['start']:p['end']])==p['pin'] and p['proof']['allOptical'])
        require(data[start['start']:name['start']]=='Both ' and data[rest['start']:rest['end']].startswith('and '))
        require(whole['start']==start['start']<name['start'] and name['end']==start['end'])
        require(data[gate['start']:gate['end']].casefold()=='until' and len(data[tail['start']:tail['end']].split())==1)
        rev=layout['revision'];group=row['group']
        service=C.Reader('editor',rev,group)
        request=service.offer(marker);result=service.compare(request,row['identity'])
        require(not result['permissions'] and result['other'] is result['comparison'] is None)
        counts['partialSubjects']+=1
        deny(lambda:C.Reader('player',rev,group));deny(lambda:C.Reader('editor','wrong',group))
        deny(lambda:C.Reader('editor',rev,group+1).offer(marker))
        deny(lambda:service.compare(request,'unrelated'))
        deny(lambda:service.compare(dict(request,other='proposed'),row['identity']))
        deny(lambda:service.compare(dict(request,receipt='altered'),row['identity']))
        for k in candidates-{marker}:deny(lambda:service.offer(k))
    require(counts['partialSubjects']==1)
    return counts
try:
    report=json.dumps(test(),sort_keys=True)+'\n'
    if '--evidence' in sys.argv:
        path=ROOT/'evidence/production/21/review-conditions.log'
        if path.exists():require(path.read_text()==report)
        else:path.write_text(report)
    print(report,end='')
except Exception as err:
    where=[(f.name,f.lineno) for f in traceback.extract_tb(err.__traceback__)]
    raise SystemExit('Review failed. '+type(err).__name__+' '+str(where)) from None
