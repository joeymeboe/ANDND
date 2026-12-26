"""Authorised *data* from the installed edition, never executable pack sources."""
import base64, json, re

def maps():
    area='private/zerotier44/release174a/campaign/offline/pack/content.'
    meta=json.loads(take(area+'json','inert pack manifest','6700fdf9878c85b1371236b72cb41978cd214ac2b4351b5eb3018e0ca7d4d99d'))
    blob=take(area+'bin','registered maps and content only','0e76db15537d6b016ed69d1f6c62aa957782e179e62079287c4b3e09ce648cb3')
    files={}
    pos=0
    for item in meta['files']:
        key=item['key']
        need(key not in files and key.endswith('.json') and item['offset']==pos,'pack range')
        data=blob[pos:pos+item['size']]
        need(digest(data)==item['sha256'],'unverified inert content')
        files[key]=data
        pos+=len(data)
    need(pos==len(blob)==meta['size'],'uncovered content')
    def read(k):
        return json.loads(files[k+'.json'])
    declarations=json.loads(take('campaign/shared-world/declarations.json','current campaign joins and creatures'))
    world=read('world/catalog-1')
    land=json.loads(take('campaign/mapmaking/open-world/world.json','Ivlis extension'))
    pack=world['pack']
    env=world['environment']
    need(pack['revision']==env['revision'] and declarations['version']==1,'content revision')
    # Apply the current measured continuation to the inert area records only.
    village=env['areas'][pack['start']]
    edge,back=[next(l for l in pack['links'] if l['id']==v) for v in ('leg-1','back-leg-1')]
    anchor=village['anchors'][edge['id']]
    dest=land['anchors']['continuation']
    need(village['pin']==land['village']['pin'] and edge['at']==anchor['at']==back['arrival']==land['anchors']['west']
         and land['tiles'][','.join(map(str,dest))]['walk'],'world join')
    edge['at']=back['arrival']=anchor['at']=dest
    left,*bounds=village['land']['bounds']
    village['land'].update(land)
    village['land']['bounds']=[min(left,land['bounds'][0]),*bounds]
    for k in ('cells','walls'):village[k].extend(land[k])
    rules=read('house/core')['data']['rules']
    atlas=read('house/geometry')['geometry']
    index=read('house/catalog')['rooms']
    join,=declarations['joins']
    street=read('house/core')['data']['inventory']['entry']
    outside=next(a for a in pack['events']+pack['npcs'] if a['id']==join['anchor'])
    endpoints=atlas['endpoints']
    out=next(e for e in endpoints.values() if e['destination']==street and e['route']==join['route'])
    first=out['origin']
    places={first,'foyer'}
    doors=[]
    house={}
    for k in sorted(places):
        scene,room,review=read('rooms/'+index[k])
        need(scene['room']==room['id']==k and scene['outline']==room['outline'],'unmatched room')
        loops=room['outline']['loops']
        edges=[[p,loop[(i+1)%len(loop)]] for loop in loops for i,p in enumerate(loop)]
        cuts=[]
        for contact in room['contacts']:
            m=contact['measure']
            if m.get('edge') and m.get('aperture'):
                cuts.append(dict(edge=m['edge'],center=m['aperture']['center'],span=m['aperture']['span']))
        # Slice only witnessed, unconditionally present furnishings for these
        # two complete shells. No plug-in, URL or geometry inference.
        need(all(x['visibility']=='when-visible' for x in scene['placements']),'conditional furnishing')
        visible=dict(version=1,loops=loops,walls=edges,partitions=room['outline']['internal'],openings=cuts,
                     pieces=list(scene['pieces'].values()),lights=[{k:x[k] for k in ('at','tone','radius')} for x in scene['lights']])
        charts={tuple(u['at']):[round((n-5)/10) for n in u['point']] for u in room['samples'] if not u['solid']}
        near={','.join(map(str,charts[tuple(v['at'])])):[charts[tuple(n)] for n in v['neighbors'] if tuple(n) in charts]
              for v in atlas['places'][k]['cells'] if not v['solid'] and tuple(v['at']) in charts}
        house[k]=dict(name=rules['rooms'][k]['name'],cells=list(charts.values()),near=near,visible=visible,chart=charts)
    def at(k,v):
        return house[k]['chart'][tuple(v)]
    for key,e in endpoints.items():
        k,t=e['origin'],e['destination']
        if k not in places|{street} or t not in places|{street}:continue
        if e['route'] not in (join['route'],'oak'):continue
        gate=rules['gates'][e['route']]
        need(gate['mode']=='free' and gate['source']==e['source'] and not e['permissions'] and
             not e['discovery'] and e['status'] in ('named','measured') and endpoints[e['reverse']]['reverse']==key,'unproven passage')
        d=dict(id='door-'+key[:16],cost=1,requires=[])
        d['from']=outside['area'] if k==street else k
        d['at']=outside['at'] if k==street else at(k,e['at'])
        d['to']=outside['area'] if t==street else t
        d['name']=join['returnLabel'] if k==street else 'Village of Barovia' if t==street else house[t]['name']
        d['arrival']=outside['at'] if t==street else at(t,e['landing'])
        d['seats']=[join['approach']] if t==street else [at(t,x) for x in e['alternatives']]
        doors.append(d)
    for x in house.values():del x['chart']
    need(len(doors)==4,'incomplete crossing')
    story=[a for a in pack['npcs'] if a['id'] in ('fire','tale')]
    need(len(story)==2 and len(pack['encounters'])==1,'pilot content drift')
    return dict(house=house,entrance=next(d['id'] for d in doors if d['from']==outside['area']),
        names={a['id']:a['name'] for a in pack['areas']},areas=env['areas'],assets=env['assets'],
        grids={a['id']:a['grid'] for a in pack['areas']},links=doors+pack['links'],events=story+pack['encounters'],
        initial=pack['rules']['facts'],actions=[a for a in pack['gameplay']['actions'] if a['id'] in ('fire','tale')],
        foes=declarations['profiles'])

def modules(names,job):
    for n in names.split():
        key='game/'+n+'.js'
        body=src(key,job)
        if n=='room-orbit':
            body=body.replace("(typeof RoomTravel==='undefined'?require('./room-travel.js'):RoomTravel)",'RoomTravel')
            # Keep the renderer and its two-person party validation intact.
            # A witnessed opponent uses a second mesh pass in the same depth buffer.
            line='hero.draw({target,right,up,dir,scale:units},poses);'
            need(body.count(line)==1,'actor pass changed')
            body=body.replace(line,
                'const eye={target,right,up,dir,scale:units};\n'
                '         hero.draw(eye,poses.slice(0,2));\n'
                '         for(const extra of poses.slice(2))hero.draw(eye,[extra]);')
        if n=='world72-scenery':
            body=body[:body.index(' function frame(entry,')]+' return Object.freeze({scenery,picks});})();'
            if ' function mine(' in body:
                body=body[:body.index(' function mine(')]+body[body.index(' function threshold('):]
        need(not re.search(r'\b(?:require|eval|import|Function)\s*\(',body),'dynamic edge '+key)
        yield key,body+'\n;\n'

def furnished():
    yield 'current shell module',"""const HouseScene=(()=>{'use strict';
const a=ok=>{if(!ok)throw Error('Room mesh')};
const art=(()=>{\n"""
    path='campaign/room-art31.cjs'
    text=src(path,'shape and material primitives')
    yield path,text[text.index('const colors='):text.index('const furnishings=')]+'return {colors,shapes}})();\n'
    path='campaign/room-orbit.cjs'
    text=src(path,'mesh encoder')
    yield path,'const encode=(()=>{const {colors}=art;\n'+text[text.index('const check='):text.index('// Keep both exact')]+'return encode})();\n'
    path='campaign/room-build/placement/coordinates.cjs'
    text=src(path,'room scale')
    yield path,'const {inSquares,unitsPerSquare:U}=(()=>{\n'+text.split('module.exports')[0]+'return {inSquares,unitsPerSquare}})();\n'
    path='campaign/room-build/render/shell/surfaces.cjs'
    text=src(path,'approved surface validation')
    yield path,text[text.index('const check='):text.index('module.exports')]+'\n'
    path='campaign/room-orbit-furnished.cjs'
    text=src(path,'furnished mesh')
    body=text[text.index('function scene('):text.index('function create(')]
    # Only plank or stone is registered here. Never choose another reader.
    body=re.sub('  const earth=.*?;\\n',"  check(!s.earth);const earth=false;\n",body)
    need('require(' not in body,'shell dependency')
    yield path,body+'return scene})();\n'

def assemble(ctx,phase):
    globals().update({k:ctx[k] for k in ('take','need','digest','encode','src','emit','HERE','PRODUCT')})
    take(HERE/'scene.py','positive scene and interface bindings')
    emit('map.json',[('current registered geography',encode(maps()))])
    tree=src('game/tactics-map.js','current RouteTree only').split('// Bell Lane combat')[0]
    need(digest(tree.encode())=='d5274fb4b3c8329941e963a39144f9302bab2833ee0441d37e18573e090dbed9','route search')
    emit('session.js',[('current RouteTree',tree),*[(f,src(HERE/f,'current development session')) for f in ('world.js','session.js')]])
    if phase=='journey':
        emit('journey.cjs',[('strict',"'use strict';\n"),*[(n,PRODUCT[n]) for n in ['creator.js','effects.js','session.js']],
            ('journey',src(HERE/'journey.js','disposable legal decisions').replace('/*map_data*/',json.dumps(PRODUCT['map.json'].decode())))])
        return
    take(HERE/'mobile.py','fresh-profile browser runner')
    meshes=json.loads(take('game/scene.json','hero range'))['meshes']
    row,=[m for m in meshes if m['name']=='hero']
    pos=row['first']*16
    hero=take('game/scene.bin','current bind pose')[pos:pos+16*row['count']]
    need(digest(hero)=='22b31f575ece29a6efa0942bc04e6426d71688c5f2a098db3e4307fda310cbbd','hero')
    emit('draw.js',[('hero mesh','const RoomHeroBytes="'+base64.b64encode(hero).decode()+'";\n'),
        *modules('hero-assets hero-styles hero-equipment hero-appearance room-travel room-distance room-mesh room-hero '
                 'world72-geometry world72-scenery room-orbit combat-tracker','current mobile 3D and initiative'),
        *furnished(),*modules('optional-rules creator-ui','current campaign editor')])
    for f in ('index.html','app.js','worker.js','storage.js'):
        emit(f,[(f,src(HERE/f,'development client and worker'))])
    css=['area','creator','combat-tracker']
    emit('app.css',[(f,src('game/'+f+'.css','current interface')) for f in css]+[('pilot',src(HERE/'app.css','development overlay'))])
    emit('browser.cjs',[('acceptance',src(HERE/'browser.cjs','isolated development journey'))])
    emit('desktop.cjs',[('strict',"'use strict';\n"),*[(n,PRODUCT[n]) for n in ['creator.js','effects.js','session.js']],
        ('offline desktop comparison',src(HERE/'desktop.cjs','exact cross-process replay').replace(
            '/*map_data*/',json.dumps(PRODUCT['map.json'].decode())))])
