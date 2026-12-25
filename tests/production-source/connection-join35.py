from collections import Counter
from copy import deepcopy
from pathlib import Path
import sys,traceback
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'campaign/production-source'))
import connection_join35 as J
from atlas import g,require

def run():
    d=J.verified();require(d==J.build() and d['shared']==d['permissions']==[])
    areas=J.S.inputs()[:2]
    graph=J.Review(d['revision'],d['scene'],d['study'])
    n=0
    def deny(f,*args):
        try:f(*args)
        except ValueError:return 1
        raise AssertionError
    for i in range(3):
        args=[d['revision'],d['scene'],d['study']];args[i]='prior'
        n+=deny(J.Review,*args)
    scope=J.S.Review()
    ids=set()
    for z in areas:
        for group in J.S.TYPES:
            for r in z[group]:
                token=scope.inspect(z['digest'],group,r['id'])['identity']
                require(token in d['areas'][z['digest']][group] and token not in ids)
                ids.add(token)
        f=deepcopy(z)
        f['events'][0]['needs']=['absent']
        n+=deny(J.possible,f)
        q=deepcopy(z)
        p,r=[e for e in q['events'] if e.get('fact')][:2]
        p['needs']=[r['fact']];r['needs']=[p['fact']]
        n+=deny(J.possible,q)
        f=deepcopy(z);f['routes'][0]['to']='unregistered'
        n+=deny(J.possible,f)
    require(len(ids)==107)
    for token,f in d['dependencies'].items():
        require(token in d['areas'][f['area']]['facts'] and not f['permissions'])
        require(all(q in d['areas'][f['area']]['people'] for q in f['readers']))
        require(all(q in ids for q in f['consumers']))
    for i,t in d['directions'].items():
        args=['editor',t['area'],t['route'],t['origin'],t['destination'],t['needs']]
        answer=graph.compare(*args);rev=d['directions'][answer['opposite']]
        require(rev['reverse']==i and rev['origin']==t['destination'] and rev['destination']==t['origin'])
        require(answer['distance'] is answer['eligibility'] is None and not answer['permissions'])
        foreign,=[x for x in d['areas'] if x!=t['area']]
        for index,val in enumerate(['player',foreign,d['areas'][foreign]['routes'][0],
            d['areas'][foreign]['places'][0],d['areas'][foreign]['places'][1],[] if t['needs'] else ['invented']]):
            trial=args.copy();trial[index]=val;n+=deny(graph.compare,*trial)
    for key,r in d['excluded'].items():
        require(d['excluded'][r['opposite']]['opposite']==key and not r['permissions'])
        n+=deny(graph.compare,'editor',areas[1]['digest'],key,r['origin'],r['destination'],[])
    print('PASS',J.DIGEST,len(ids),'scoped identities,',len(d['dependencies']),'producers,',
          sum(len(v['consumers']) for v in d['dependencies'].values()),'uses,',len(d['directions']),'directions in two isolated studies.')
    print('PASS',n,'refusals including cycles, orphan requirements, changed scope, unregistered endpoint and foreign identity.')
    print('HOLD',dict(Counter(r['reason']for r in d['excluded'].values())),'outside the local reader. No campaign activation, cross-study permission, cost, occupancy or visibility.')

if __name__=='__main__':
    try:run()
    except Exception as e:
        print(type(e).__name__,[(x.name,x.lineno)for x in traceback.extract_tb(e.__traceback__)]);sys.exit(1)
