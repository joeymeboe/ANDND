"""Join the hosted opening to private citations. No positions or play access."""
from hashlib import sha256
from intro_links import DIGEST as LINKS
import json
import connection_scene as C
from atlas import g, require, L
import intro_witness37 as W
import intro_reference as I

BASE = C.ROOT.parents[1] / 'production-source'
OUTPUT = BASE / 'session40' / 'admission.json'
SURVEY = '788b94aaf4eb1ece489d1442893469d21ac62b0c3ad20124ac8ea4bbf017b2cd'
LIMITS = 'ff945bca178d51ab8c131e8e57f47a2c45f81d4ffef304e222a9ec88a2c000b5'

def read(path, expected):
    g.src.ensure_private(path)
    data=path.read_bytes()
    require(sha256(data).hexdigest()==expected)
    return json.loads(data,object_pairs_hook=g.src.unique)

def compile_visit():
    src=read(BASE/'intro.json',C.R.INTRO)
    spec=read(BASE/'introductory-review.json',W.DEFINITIONS)
    extra=read(BASE/'introductory-boundaries.json',LIMITS)
    area=read(C.ROOT.parent/'intro.andnd',W.AREA)
    survey=read(C.ROOT/'open40.json',SURVEY)
    refs=read(BASE/'optical-v1/intro-reference34.json',I.DIGEST)
    links=read(BASE/'optical-v1/intro-links35.json',LINKS)
    witness=read(BASE/'optical-v1/intro-witness37.json',W.DIGEST)
    scene,_,_,routes,_=C.sources()
    units,_,_=L.inputs()
    pages={r['pdf']:r for r in units.values()}
    def proof(p):
        page=pages[p['pdf']]
        require(page['pin']==p['pin'] and 0<=p['start']<p['end']<=len(page['text']))
        raw=page['text'][p['start']:p['end']]
        require(sha256(raw.encode()).hexdigest()==p['text'])
        return p
    require(extra['parent']==W.DEFINITIONS and extra['map']==area['digest']==spec['area'])
    require(survey['scene']==refs['scene']==scene['revision'] and not survey['permissions'])
    require(survey['revision']==refs['revision']==routes['revision']==links['revision'])
    require(survey['authority']=='citation-only' and survey['route'] is None and survey['arrival'] is None)
    require(src['revision']==spec['revision']==extra['source'] and src['entry']==area['entry'])
    actions={t['id']:t for t in spec['actions']}
    cases={t['id']:t for t in src['cases']}
    require(actions.keys()==cases.keys()==witness['procedures'].keys())
    people=spec['actors']
    rules=spec['rules']
    for a in actions.values():proof(a['proof'])
    for k,p in rules.items():
        if k.endswith('Proof'):proof(p)
    for t in ('objects','items'):
        for obj in spec[t]:proof(obj['proof'])
    # Every reader option has a physical room association. This does not
    # assert a tile, visibility, travel time, or a location for the source NPC.
    places={r['id']:dict(events=[],people=[],objects=[],items=[],exits=[],procedures=[]) for r in area['places']}
    for kind in ('events','objects','items','actions'):
        for row in spec[kind]:
            places[row['place']]['procedures' if kind=='actions' else kind].append(row['id'])
    for row in area['people']:
        require(row['id'] in people['members'] and row['at']==people['initial'])
        places[row['at']]['people'].append(row['id'])
    require({x['id'] for x in spec['events']}=={x['id'] for x in area['events']})
    for c in refs['controls'].values():
        require(not c['permissions'])
        route,=[r for r in area['routes'] if r['id']==c['control']]
        require({route['from'],route['to']}=={c['origin'],c['destination']})
        places[c['origin']]['exits'].append(dict(target=route['id'],to=c['destination'],
            mode=c['status'],requires=route.get('needs',[]),distance=None,coordinate=None))
    # Count source identities separately from rooms. Several labels can
    # designate the same space. Never synthesize a room from an observation.
    inventory={}
    for key,row in links['reverse'].items():
        slot=routes['places'][row['place']]
        require(not row['permissions'])
        inventory[key]=dict(place=row['place'],room=slot['staged'],frame=row['frame'],
            cited=row['references'],proof=row['proof'],movement=None)
    ends=survey['outward']
    pairs={}
    for edge in routes['held']:
        link=routes['links'][edge]
        require(link['basis']=='inferred' and not link['control'])
        members=[link['a'],link['b']]
        local,=[k for k in members if routes['places'][k]['staged']]
        far,=[k for k in members if k!=local]
        room=routes['places'][local]['staged']
        which,=[t for t in ('passage','encounter') if actions[extra[t]['procedure']]['place']==room]
        info=extra[which]
        require(info['edge'] in src['deferred'].values() and info['edge']['twoWay'] and info['edge']['distanceFt'] is None)
        evidence=list(map(proof,info['proof']))
        for start,end in ((local,far),(far,local)):
            id=C.R.seal([C.ROUTES,edge,start,end])
            rev=C.R.seal([C.ROUTES,edge,end,start])
            side=ends[id]
            require(side['reverse']==rev and ends[rev]['reverse']==id and side['place']==C.R.seal(routes['places'][start]))
            require(not side['permissions'] and all(side[k] is None for k in ('opening','feet','arrival','occupancy')))
            require(bool(side['asset'])==(start==local))
            pairs[id]=dict(side=side,reverse=rev,fromPlace=start,toPlace=end,local=room,outgoing=start==local,
               procedure=info['procedure'],source=evidence,kind=which,range=info.get('range'),
               eligibility='return-after-opening' if which=='passage' and start==local else
                           'inspect-unbolt-push' if which=='passage' else 'board-approach' if start==local else 'board-return',
               charge=None,time=None,arrival=None,quest=None,permissions=[])
    require(set(pairs)==set(ends) and len(pairs)==4)
    milestones=[]
    page=pages[212]
    for level,at,marker in ((2,1068,'2nd level'),(3,1153,'3rd level')):
        require(page['text'][at:].lower().startswith(marker))
        milestones.append(dict(level=level,source=page['pin'],offset=at,readerFact=None))
    return dict(format='opening.admission.1',revision=refs['revision'],scene=refs['scene'],
        sources=[SURVEY,W.AREA,C.R.INTRO,W.DEFINITIONS,LIMITS,I.DIGEST,LINKS,W.DIGEST,C.ROUTES],
        rooms=places,inventory=inventory,onward=pairs,milestones=milestones,permissions=[])

def validate(data):
    require(g.encode(compile_visit())==g.encode(data))
    slots=list(data['inventory'].values())
    return dict(keys=len(slots),associated=sum(bool(r['room']) for r in slots),
        unassociated=sum(not r['room'] for r in slots),rooms=len(data['rooms']),
        contacts=sum(len(x['people']) for x in data['rooms'].values()),
        controls=sum(len(x['exits']) for x in data['rooms'].values()),
        directions=len(data['onward']),movements=sum(bool(x['permissions']) for x in data['onward'].values()),
        awards=sum(bool(x['readerFact']) for x in data['milestones']))

if __name__=='__main__':
    record=compile_visit()
    payload=g.encode(record)
    if not OUTPUT.exists():
        with OUTPUT.open('xb') as f:f.write(payload)
    require(OUTPUT.read_bytes()==payload)
    print(sha256(payload).hexdigest(),validate(record))
