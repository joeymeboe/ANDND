"""Join only cross-group and split-label candidates to World claims, checking reciprocal coverage."""
from pathlib import Path
from collections import Counter
import sys,json,traceback
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root/'private/campaigns/production-maps'),str(root)]
import region_references39 as S
import markers38 as M
from atlas import require

def run():
    data=S.R.verified();rev=data['revision'];reader=S.Reviewer(rev);other=S.Reviewer(rev)
    regions=M.Reviewer(S.MARKERS);counts=Counter();passed=set();denied=0
    def deny(*args):
        nonlocal denied
        try:other.inspect(*args)
        except ValueError:denied+=1;return
        raise AssertionError
    extras=S.bound(S.E.NAME,S.E.DIGEST)['rows']
    for name,r in data['regions'].items():
        packet=M.w.authoring('map-citations',M.ROLL,name)
        inspect,verify=regions.bind('map-citations',name,packet)
        for identity in r['identities']:
            keys={k:'cross-group'for k in data['identities'][identity]['incoming']
                  if data['references'][k]['source']!=data['references'][k]['destination']}
            keys.update({k:'extended'for k,v in extras.items()if v['identity']==identity})
            if not keys:continue
            try:claim=inspect(identity)
            except ValueError:claim=None
            if claim:verify(identity,claim)
            for k,kind in keys.items():
                args=('map-citations',k,name,packet,identity,claim)
                if not claim or claim['window'] is None:
                    counts[kind+('-held'if not claim else '-unfitted')]+=1;deny(*args);continue
                outcome=reader.inspect(*args)
                require(outcome==other.inspect(*args) and outcome['reciprocalCitations']==0 and not outcome['permissions'])
                require(all(outcome[t] is None for t in ('movement','placement','arrival','eligibility','reverse')))
                counts[kind+'-window']+=1;passed.add(identity)
                deny('story',*args[1:]);deny(*args[:-1],dict(claim,window=claim['window']+1))
                deny(*args[:-1],dict(claim,movement=True));deny(*args[:3],dict(packet,approved=True),identity,claim)
                deny(*args[:4],'other',claim)
    require(counts==reader.counts() and len(passed)==2 and sum(counts.values())==71)
    print('PASS',json.dumps(counts,sort_keys=True),denied,'refusals. Two distinct identities, no reciprocal fitted citation.')
    print('HOLD source citations only. No measured origin or landing, trigger, cost, movement, return permission or disclosure.')
if __name__=='__main__':
    try:run()
    except Exception as ex:
        print('Failure',type(ex).__name__,[(s.name,s.lineno)for s in traceback.extract_tb(ex.__traceback__)])
        raise SystemExit(1)
