"""One pinned inventory for private in-house review. Never authorize travel from a citation."""
from collections import Counter
from hashlib import sha256
import first_visit40 as A
import atlas_identities as I
import atlas_predicates as P
import region_sources38 as R
from atlas import g,require,L

ROOT=A.BASE/'house'
DEST=ROOT/'inventory43.json'
ADMISSION='c84b9f085d7b42a16733320ede38b6dd34fe73dd38c3d915089fa6049642925e'
PINS=[I.PACKAGE,A.C.ROUTES,A.I.DIGEST,A.LINKS,ADMISSION,R.DIGEST,P.CLAIMS]
RULES='house.1'
def material():
    src=I.inputs()[0]
    return src,{r['id']:I.key(r['kind'],r['id'])for r in src}

def build():
    adm=A.read(A.OUTPUT,ADMISSION)
    scene,_,_,routes,staged=A.C.sources()
    rev=routes['revision']
    plate=A.I.export('map-citations',rev,scene['revision'])
    refs=A.read(A.BASE/'optical-v1/intro-links35.json',A.LINKS)
    require(rev==refs['revision']==adm['revision'] and scene['revision']==adm['scene'])
    records,ids=material()
    units,layout,_=L.inputs()
    graph=P.graph()
    require(rev==layout['revision']==graph['revision'])
    group=refs['group']
    pages={k:q['pin'] for k,q in units.items()if graph['records']['sites'][k]['group']==group}
    require(len(pages)==10)
    manifest={}
    for r in records:
        local=set(pages).intersection(r['evidence'])
        require(local and r['access']=='gm')
        uid=ids[r['id']]
        manifest[uid]=dict(kind=r['kind'],basis=r['basis'],citations=sorted(local),source=g.checksum(r))
        require(manifest[uid]['source']==graph['records']['entries'][uid]['source'])
    slots={v['place']:key for key,v in refs['reverse'].items()}
    floors={}
    lookup={}
    places={}
    for r in records:
        if r['kind']!='place':continue
        ident=ids[r['id']]
        src=routes['places'][ident]
        require(src['source']==g.checksum(r))
        floor=src['level']
        rid=src['staged'] or 'h'+ident.split('-')[1][:15]
        require(rid not in places)
        key=slots.get(ident)
        if key:
            frame=refs['reverse'][key]['frame']
            require(frame in plate['frames'] and key in adm['inventory'] and
                    plate['keys'][key]['tag'].split('.')[1].lower()==r['data']['key'].lower())
            require(floors.setdefault(floor,frame)==frame)
            lookup[r['data']['key']]=rid
        boundary=src['staged']==staged['entry']
        role='threshold' if boundary else 'index' if not src['traversable'] else 'room' if key else 'junction'
        places[rid]=dict(place=ident,staged=src['staged'],floor=floor,identity=key,
            role=role,code=r['data']['key'],label=r['data']['name'],traversable=src['traversable'],
            review=src['source'],permissions=[])
    byid={v['place']:k for k,v in places.items()}
    require(set(byid)==routes['places'].keys() and len(slots)==len(plate['keys'])==len(lookup))
    require({k for k,v in places.items() if v['staged']}==adm['rooms'].keys())
    for r in records:
        if r['kind']!='place':continue
        room=places[byid[ids[r['id']]]]
        room['frame']=floors.get(room['floor'])
        require((room['frame'] is None)==(room['role']=='threshold'))
        room['aliasOf']=lookup.get(r['data'].get('printedKey'))
        if room['aliasOf']:require(places[room['aliasOf']]['role']=='index')
    links={}
    sides={}
    for r in records:
        if r['kind']!='route':continue
        ident=ids[r['id']]
        old=routes['links'][ident]
        route=old['control']['route'] if old['control'] else 'r'+ident.split('-')[1][:15]
        require(route not in links and r['basis']=='inferred' and old['source']==g.checksum(r))
        src,dst=old['a'],old['b']
        require([ids[r['data'][k]] for k in ('start','end')]==[src,dst])
        left,right=byid[src],byid[dst]
        require(all(places[t]['traversable'] for t in (left,right)))
        kind='threshold' if staged['entry'] in (left,right) else 'interior'
        pair=[A.C.R.seal([A.C.ROUTES,ident,x,y]) for x,y in [(src,dst),(dst,src)]]
        for i,(x,y) in enumerate([(left,right),(right,left)]):
            token=pair[i]
            require(token not in sides)
            status='measure'
            if old['control']:
                item=plate['controls'][token]
                require((item['origin'],item['destination'],item['control'])==(x,y,route))
                status=item['status']
            if ident in routes['held']:
                require(token in adm['onward'] and kind=='interior')
                status='prior-boundary'
            sides[token]=dict(origin=x,destination=y,route=route,reverse=pair[1-i],
                status=status,frame=places[x]['frame'],landing=None,permissions=[])
        links[route]=dict(edge=ident,a=left,b=right,mode=r['data']['mode'],kind=kind,
            gate=old['gate'],control=route if old['control'] else None,ends=pair,permissions=[])
    require({e['edge']for e in links.values()}==set(routes['links']) and len(sides)==2*len(links))
    require(set(plate['controls'])|set(adm['onward'])<=sides.keys())
    bank=R.verified()
    held={k:v for k,v in bank['open'].items()if v['owner']==group}
    isolated={}
    for m in P.trusted('atlas-claims',P.CLAIMS)['markers']:
        if m['unit'] not in pages:continue
        k=g.checksum(['cue-dependency',m['unit'],m['id']])
        if k not in held:continue
        require(m['reason']=='outside' and not m['target'])
        isolated[k]=dict(basis=g.checksum(m),status='external',permissions=[])
    require(held.keys()==isolated.keys())
    data=dict(format='house.inventory.1',rules=RULES,revision=rev,scene=scene['revision'],inputs=PINS,
        entry=staged['entry'],pages=pages,records=manifest,floors=floors,places=places,routes=links,
        endpoints=sides,exclusions=isolated,permissions=[],authority='authoring-only')
    data['edition']=g.checksum(data)
    return data

def publish(path,data):
    g.src.ensure_private(ROOT,True)
    payload=g.encode(data)
    if not path.exists():
        with path.open('xb')as out:out.write(payload)
    g.src.ensure_private(path)
    require(path.read_bytes()==payload)
    return sha256(payload).hexdigest()

if __name__=='__main__':
    import os
    os.umask(0o077)
    data=build()
    print(publish(DEST,data),data['edition'],len(data['records']),len(data['pages']))
    print(dict(Counter(v['role']for v in data['places'].values())),dict(Counter(v['status']for v in data['endpoints'].values())))

PIN='fcf9f19b939d3bc486e53e35ee9caa67ed1139b8f04391569710e0d55bb2847c'
EDITION='64adfcf7fed9a492fc6496fa66c7f1d1e8822a76854bf7559c15381265a9ea15'
def verified():
    data=A.read(DEST,PIN)
    require(data['edition']==EDITION and data['inputs']==PINS and data['rules']==RULES)
    return data
