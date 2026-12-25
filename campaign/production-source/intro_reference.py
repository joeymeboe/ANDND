"""Private handoff from the licensed plate and existing reader to the scene editor."""
from collections import Counter
from atlas import g, require
from atlas_rulebook import bound
import atlas_panels as A
import connection_scene as C

NAME = 'intro-reference34'
PARENTS = [A.SCOPE, A.PANEL, A.INDEX, C.SCENE, C.LIMITS, C.CONNECTION, C.R.INTRO, C.ROUTES]

def build():
    handoff, panels, scope = A.inputs()
    units, layout, _ = A.L.inputs()
    scene, models, limits, routes, reader = C.sources()
    history = C.verified()
    rev = layout['revision']
    require(rev == history['revision'] == routes['revision'] == scope['revision'])
    require(scene['pins']['handoff.json'] == A.INDEX and C.build() == history)
    attachments = {x['asset']: x for x in handoff['attachments']}
    figure, = {panels['frames'][r['frame']]['plate'] for r in attachments.values()}
    plate = scope['plates'][figure]
    unit = units[plate['unit']]
    require(plate['source'] == unit['pin'] and figure in unit['figures'] and plate['role']=='survey')
    frames = {k:v for k,v in panels['frames'].items() if v['plate']==figure}
    keys = {}
    for tag in unit['keys']:
        ref = scope['approved'][tag]
        ident = handoff['aliases'][tag]
        owner = handoff['owners'][ident]
        obs = panels['references'][tag]
        positions = obs['observations']
        frame, = owner['frames']
        require(obs['identity'] == ref['identity'] == ident and owner['key']==tag)
        require(owner['prior']==obs['prior']=='citation' and owner['status']==obs['status']=='observed')
        require(ref['kind']=='plan-key' and ref['figure']==figure and ref['scope']==obs['scope']==owner['scope'])
        require(ref['unit']==obs['unit']==unit['id'] and obs['source']==ref['source']==unit['pin'])
        require(not owner['permissions'] and owner['frames']==[frame] and tag in frames[frame]['keys'])
        require(positions and all(pos['frame']==frame and A.location(panels,pos)[0]==figure for pos in positions))
        keys[ident] = dict(tag=tag, citation=ref, observations=positions, permissions=[])
    require(len(keys)==len(unit['keys'])==57 and all(not r['permissions'] for r in frames.values()))
    require(Counter(k for f in frames.values() for k in f['keys']) == Counter(unit['keys']))
    placed = {v['staged']:k for k,v in routes['places'].items() if v['staged']}
    assets = {}
    for model in models['models']:
        place = model['place']
        item = attachments[model['file']]
        if item['identity'] is not None:
            require(item['status']=='survey only' and keys[item['identity']]['observations'][0]['frame']==item['frame'])
        else:
            require(item['status']=='named only')
        assets[place] = dict(model=model['id'], source=placed[place], attachment=item,
                             modelPin=g.checksum(model), permissions=[])
    require(len(assets)==len(placed)==len(attachments)==16)
    controls = {}
    for name,link in routes['links'].items():
        if not link['control']: continue
        route = link['control']['route']
        cmd, = [c for c in reader['routes'] if c['id']==route]
        for src,dst in [('from','to'),('to','from')]:
            a,b = cmd[src],cmd[dst]
            token = C.R.seal([C.ROUTES,name,placed[a],placed[b]])
            row = history['rows'][token]
            require(token==history['rows'][row['reverse']]['reverse'] and row['observed'])
            require(row['status']==('reader-only' if route in limits['routes'] else
                                    'discovery-required' if cmd['needs'] else 'staged'))
            controls[token] = dict(origin=a, destination=b, control=route, reverse=row['reverse'],
                                   status=row['status'], evidence=g.checksum(row), permissions=[])
    require(len(controls)==32 and all(r['reverse'] in controls for r in controls.values()))
    return dict(format='intro-reference.1',revision=rev,scene=scene['revision'],inputs=PARENTS,
                authority='offline-review-only',permissions=[],figure=figure,plate=plate,
                frames=frames,keys=keys,assets=assets,controls=controls,
                limits=dict(activation=False,occupancy=False,travel=False,visibility=False,
                            tactical=False,speaker=False,distance=None,clearance=False))

def export(role,revision,scene):
    require(role=='map-citations')
    doc=bound(NAME,DIGEST)
    require(doc['revision']==revision and doc['scene']==scene and doc['inputs']==PARENTS and not doc['permissions'])
    return doc

def accept(doc,revision,scene):
    require(g.encode(doc)==g.encode(export('map-citations',revision,scene)))
DIGEST='832ee94ff2a0ac0dc656930dadfb3b727f844838aaca69293390468b9bd8978e'
