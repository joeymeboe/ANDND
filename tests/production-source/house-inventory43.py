"""Floor-first comparison from the private panel handoff to the local package."""
from pathlib import Path
import sys,traceback
from collections import Counter
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'campaign/production-source'))
import house_inventory43 as H
from atlas import g,require
def run():
    inv=H.verified()
    require(H.build()==inv)
    plate=H.A.I.export('map-citations',inv['revision'],inv['scene'])
    package,ids=H.material()
    src={ids[r['id']]:r for r in package}
    require(g.checksum({k:v for k,v in inv.items() if k!='edition'})==inv['edition'])
    require(len(src)==len(inv['records'])==204 and set(src)==set(inv['records']))
    for k,r in src.items():
        require(g.checksum(r)==inv['records'][k]['source'])
        require(set(r['evidence'])&inv['pages'].keys()==set(inv['records'][k]['citations']))
    places=inv['places']
    seen=set()
    labels=observations=0
    for fid,frame in plate['frames'].items():
        for tag in frame['keys']:
            key,=[i for i,q in plate['keys'].items()if q['tag']==tag]
            id,=[i for i,p in places.items() if p['identity']==key]
            require(id not in seen)
            seen.add(id)
            place=places[id]
            require(place['frame']==fid==inv['floors'][place['floor']])
            require(place['code'].lower()==tag.split('.')[1].lower())
            for obs in plate['keys'][key]['observations']:
                require(obs['frame']==fid and not place['permissions'])
                observations+=1
            labels+=1
    require(labels==57 and observations==59)
    for id in places.keys()-seen:
        p=places[id]
        require(p['role']in ('junction','threshold') and not p['identity'])
        if p['aliasOf']:require(places[p['aliasOf']]['role']=='index' and p['aliasOf']in seen)
    require(sum(bool(p['aliasOf'])for p in places.values())==3)
    require(len(set(p['place']for p in places.values()))==len(places)==67)
    graph={i:set()for i in places}
    routes=inv['routes']
    checks=0
    for key,t in inv['endpoints'].items():
        r=routes[t['route']]
        origin=places[t['origin']]['place']
        to=places[t['destination']]['place']
        require(key==H.A.C.R.seal([H.A.C.ROUTES,r['edge'],origin,to]))
        rev=inv['endpoints'][t['reverse']]
        require(rev['reverse']==key and rev['origin']==t['destination'] and rev['destination']==t['origin'])
        require(key in r['ends'] and not t['permissions'] and not r['permissions'] and not t['landing'])
        require({origin,to}=={ids[src[r['edge']]['data'][k]]for k in ('start','end')})
        require(t['origin']!=t['destination'])
        graph[t['origin']].add(t['destination'])
        if key in plate['controls']:
            c=plate['controls'][key]
            require(c['control']==t['route'] and c['origin']==t['origin'] and c['destination']==t['destination'])
            checks+=1
    trail=set()
    todo=[inv['entry']]
    while todo:
        i=todo.pop()
        if i not in trail:
            trail.add(i)
            todo.extend(graph[i])
    require(trail=={k for k,p in places.items()if p['traversable']})
    require(checks==32 and len(routes)==72 and sum(map(len,graph.values()))==144)
    require(len(inv['exclusions'])==1 and not inv['permissions'])
    print('PASS',inv['edition'],'records',len(src),'units',len(inv['pages']),'floors',len(inv['floors']))
    print('PASS',labels,'keys',observations,'observations',dict(Counter(p['role'] for p in places.values())))
    print('PASS 3 split aliases, 16 staged IDs, 32 prior directions, 72 candidate pairs, 144 reversible IDs, 1 external dependency excluded. No access.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('FAIL',type(e).__name__,[f.lineno for f in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
