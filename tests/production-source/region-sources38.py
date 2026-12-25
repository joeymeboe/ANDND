"""Verify all World packets and independently account for both sides of each source link."""
from collections import Counter
from pathlib import Path
import json,sys,traceback
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root/'private/campaigns/production-maps'),str(root)]
import region_sources38 as E
import rollup38 as world
from atlas import require,g

def main():
    doc=E.verified();require(E.build()==doc and world.PIN==E.ROLLUP)
    graph=E.B.graph();base=E.B.verified()
    tally=Counter();reasons=Counter()
    r=E.Register(doc['revision']);other=E.Register(doc['revision'])
    def deny(f,*a):
        try:f(*a)
        except ValueError:tally['refused']+=1;return
        raise AssertionError
    deny(E.Register,'other')
    refs=doc['references'];index={r['id']:r for gp in base['groups'].values()for r in gp['records']}
    forward={key for key,v in index.items()if v['kind']in ('cue-dependency','outbound')}
    incoming={key for key,v in index.items()if v['kind']=='inbound'}
    for row in refs.values():
        forward.remove(row['outbound'])
        if row['inbound']:incoming.remove(row['inbound'])
        else:require(row['kind']in ('dependency','local-heading'))
        if row['target']in doc['identities']:
            tally['spatial']+=1;tally['across']+=row['source']!=row['destination']
    require(not incoming and forward==doc['open'].keys())
    loc={i:item['unit']for i,item in graph['anchors'].items()}
    assigned=set()
    for name in doc['regions']:
        p=world.authoring('map-citations',E.ROLLUP,name)
        a=r.bind('map-citations',name,p);b=other.bind('map-citations',name,p)
        deny(r.bind,'player',name,p);deny(r.bind,'map-citations',name,dict(p,approved=True))
        deny(r.bind,'map-citations',name,dict(p,body=dict(p['body'],directedSeams=[1])))
        deny(r.bind,'map-citations',name,dict(p,revision='old'))
        foreign=next(iter(set(doc['identities'])-set(p['body']['identities'])))
        deny(a.inspect,foreign)
        for ident,q in p['body']['identities'].items():
            require(ident not in assigned);assigned.add(ident)
            rel=[row for row in refs.values()if row['target']==ident]
            require(all(row['inbound'] is None or index[row['inbound']]['unit']==loc[ident]for row in rel))
            if q['state']=='held' or len(q['frames'])!=1:
                deny(a.inspect,ident);tally['held']+=1;tally['heldUses']+=len(rel);continue
            view=a.inspect(ident);require(view==b.inspect(ident))
            require(view['references']==len(rel) and view['otherGroups']==sum(row['source']!=row['destination']for row in rel))
            require(not view['permissions'] and all(view[k] is None for k in ('movement','arrival','eligibility','reader')))
            tally['reopened']+=1;tally['citedUses']+=view['references'];tally['otherGroups']+=view['otherGroups']
        tally['regions']+=1
    require(len(assigned)==536 and not doc['approved'] and tally['spatial']==938 and tally['across']==63)
    require(tally['heldUses']+tally['citedUses']==tally['spatial'])
    require(not any(v['permissions']for v in doc['excluded'].values()))
    reasons.update(x['block']for x in doc['excluded'].values())
    print('PASS',E.DIGEST,json.dumps(tally,sort_keys=True))
    print('PASS',len(refs),'citation and dependency pairs,',len(forward),'unresolved destinations,',
          len(doc['excluded']),'excluded directions',json.dumps(reasons,sort_keys=True))
    print('HOLD no authorized neighboring landing, trigger, cost, reverse policy, world visibility or handoff.')
if __name__=='__main__':
    try:main()
    except Exception as ex:
        print('Failure',type(ex).__name__,[(s.name,s.lineno)for s in traceback.extract_tb(ex.__traceback__)])
        raise SystemExit(1)
