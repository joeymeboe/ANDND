"""Independently inspect physical joins, truth tables and the restored source-only balance."""
from itertools import product
from pathlib import Path
from collections import Counter
from runpy import run_path
import sys,traceback,json
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root/'private/campaigns/production-source'),str(root)]
import source_register38 as S
import line_cases38 as F
from atlas import g,L,require,pin
reference=run_path(str(Path(__file__).with_name('optical-review37.py')))['expected']
def expect(mode,v):
    if mode=='two-qualifiers':
        return ['unwritten' if False in z else 'pending' if None in z else 'inspect' for z in ([v[0]],v[:2],[v[0],v[2]])]
    if mode in ('quoted-expiry','historical'):
        return [mode+'-'+{None:'pending',False:'continuing',True:'expired'}[v[0]]]
    return reference(mode,v)

def main():
    u,l,path=L.inputs();rev=l['revision'];current=S.register(rev);before=S.O.balance(rev)
    require(current==S.build())
    lines=S.verified();require(F.build()==lines)
    tally=Counter();reasons=Counter()
    def deny(f,*args):
        try:f(*args)
        except ValueError:tally['refusals']+=1;return
        raise AssertionError
    deny(S.register,'old')
    head=g.checksum(['local',1]);old=g.checksum(['local',0]);primary=S.Reader(rev);other=S.Reader(rev)
    prior=S.O.R.Editor(rev);names=set();unresolved=set()
    full=S.O.verified()['rows'];changed={sid for sid,v in full.items()if v['status']=='reading-order'}
    require(changed==set(lines['rows'])|set(lines['deferred']) and not lines['rows'].keys()&lines['deferred'].keys())
    for sid,r in lines['rows'].items():
        require(full[sid]['markers']==r['markers'] and not r['permissions'])
        require(len(r['whole']['lines'])==1 and len(r['markers'])==len(r['cues']))
        for v in [*r['terms'],*r['parts'],*r['cues'],r['claim'],r['whole']]:
            require(not v['missing'] and v['pin']==pin(u[r['unit']]['text'][v['start']:v['end']]))
            require(v['lines'].items()<=r['whole']['lines'].items())
    for k,group in current['groups'].items():
        n=int(k);raw=prior.export('source',n)
        x=primary.bind(raw,'source',n,head);y=other.bind(raw,'source',n,head)
        stale=other.bind(raw,'source',n,old);data=x.export()
        require(y.restore(data)==group and x.offers()==y.offers())
        deny(stale.restore,data);deny(y.restore,data+b' ');deny(y.restore,raw)
        deny(other.bind,raw,'story',n,head);deny(other.bind,raw,'source',(n+1)%25,head)
        deny(other.bind,raw,'source',n,'bad')
        tally['groups']+=1;tally['conditionGroups']+=bool(group['counts']['heldConditions']);tally.update(group['counts'])
        require(group['writer'] is None and not group['permissions'] and group['counts']['without']>0)
        require(before['groups'][k]['issues'].keys()==group['issues'].keys())
        for i,r in group['issues'].items():
            origin=before['groups'][k]['issues'][i]
            require(all(r[z]==origin[z] for z in origin if z not in ('comparison','need')))
            require(not r['permissions'] and i not in names)
            names.add(i)
            if r['need']:
                unresolved.add(r['need']['receipt']);reasons[r['need']['reason']]+=1
                require(r['need']==origin['need'] and not r['comparison'])
            if r.get('partial'):require(r['need'])
            if r.get('edition'):tally['new']+=1;require(r['originalHold'] and not r['need'] and r['comparison'])
        for offer in x.offers():
            tally['lineCases']+=1;tally['lineMarkers']+=len(offer['entries'])
            for v in product((True,False,None),repeat=len(offer['terms'])):
                facts=dict(zip(offer['terms'],v));res=x.compare(head,offer,facts)
                require(y.compare(head,offer,facts)==res and expect(offer['mode'],v)==res['status'])
                require(not res['permissions'] and not res['audience'] and all(res[q]is None for q in ('writer','activation','effect','eligibility')))
                tally['reopened']+=1
            deny(stale.compare,old,offer,facts);deny(x.compare,old,offer,facts)
            deny(y.compare,head,dict(offer,mode='ignore'),facts)
            deny(y.compare,head,offer,{k:1 for k in facts});deny(x.compare,head,offer,{})
            deny(y.compare,head,offer,dict(facts,allow=True))
    tally['heldContexts']=len(unresolved)
    require([tally[k]for k in ('groups','conditionGroups','issues','without','supplemented','unchanged','related','partial',
        'new','lineCases','lineMarkers','heldConditions','heldContexts','missingTargets')]==[25,21,2313,1407,680,226,73,5,30,12,20,345,301,102])
    print('PASS',S.REGISTER,json.dumps(tally,sort_keys=True))
    print('HOLD',json.dumps(reasons,sort_keys=True))
    print('All groups have outstanding issues. Source editor only. No speaker, travel, permission or writer changes.')
if __name__=='__main__':
    try:main()
    except Exception as ex:
        print('Failure',type(ex).__name__,[(s.name,s.lineno)for s in traceback.extract_tb(ex.__traceback__)])
        raise SystemExit(1)
