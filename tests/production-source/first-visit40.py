"""Compare the two independent authoring boundaries and fail closed on stale grants."""
from pathlib import Path
from copy import deepcopy
import sys,traceback
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root/'private/campaigns/production-maps')]
import first_endpoints40 as E
import onward40 as W
from atlas import require,g
V=E.V

def run():
    adm=V.read(V.OUTPUT,E.ADMISSION)
    stats=V.validate(adm)
    require(stats==dict(keys=57,associated=14,unassociated=43,rooms=16,contacts=2,
                        controls=32,directions=4,movements=0,awards=0))
    d=V.read(E.FILE,E.PIN);require(g.encode(E.build())==g.encode(d))
    require(d['inputs'][1]==W.PIN and W.ADMISSION==E.ADMISSION)
    denied=0
    def reject(fn,*args):
        nonlocal denied
        try:fn(*args)
        except ValueError:denied+=1;return
        raise AssertionError
    for key in ('onward','rooms','inventory','milestones','permissions'):
        wrong=deepcopy(adm)
        if key=='onward':next(iter(wrong[key].values()))['charge']=0
        elif key=='milestones':wrong[key][0]['readerFact']='test'
        elif key=='permissions':wrong[key].append('allow')
        else:wrong[key].pop(next(iter(wrong[key])))
        reject(V.validate,wrong)
    opts=(E.ROLE,d['revision'],d['scene'])
    seen={}
    for tid,t in adm['onward'].items():
        ticket=W.inspect(*opts,W.PIN,tid)
        W.accept(*opts,W.PIN,tid,ticket)
        args=(*opts,tid,ticket);answer=E.inspect(*args)
        E.accept(*args,answer);seen[tid]=answer
        require(answer['opposite']==t['reverse'])
        require(answer['titleMatch']==answer['digitConflict']==(t['kind']=='encounter'))
        require(answer['twoReferences']==(t['kind']=='passage'))
        require(not answer['permissions'] and all(answer[field] is None for field in
              ('travel','activation','placement','arrival','charge','duration')))
        for j in range(4):
            bad=list(args);bad[j]='other';reject(E.inspect,*bad)
        for field,fake in (('activation',True),('placement',0),('permissions',['allow']),('duration',0),('proof','')):
            reject(E.accept,*args,dict(answer,**{field:fake}))
        reject(E.inspect,*args[:-1],dict(ticket,charge=0))
        reject(E.inspect,*args[:-1],W.inspect(*opts,W.PIN,t['reverse']))
    require(len(set(v['proof'] for v in seen.values()))==4)
    for tid,response in seen.items():require(seen[response['opposite']]['opposite']==tid)
    require(set(adm['inventory'])==set(d['keys']))
    headings=[x['title'] for x in d['keys'].values()if x['title']]
    print('PASS',E.ADMISSION,stats)
    print('PASS',E.PIN,'matched directions',len(seen),'refusals',denied,'headings',len(headings),
          'dual label',sum(bool(x['number'])for x in headings),'dual line',sum(bool(x['whole'])for x in headings))
    print('HOLD two reciprocal studies. One optical conflict preserved. No activation, charge, placement or travel.')
if __name__=='__main__':
    try:run()
    except Exception as err:
        print('FAIL',type(err).__name__,[(x.name,x.lineno)for x in traceback.extract_tb(err.__traceback__)])
        sys.exit(1)
