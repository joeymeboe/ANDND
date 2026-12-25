"""Reconcile point-in-time scene observations with each directed source claim.

A location arrow names a reviewed command in one frozen play. It does not
permit movement in another play, disclose a gated control or imply a distance.
"""
from collections import Counter,defaultdict
from pathlib import Path
import json
import connection_records as R
from connection_panels import ROUTES
from atlas import g,require
from atlas_rulebook import bound

ROOT=Path(__file__).resolve().parents[2]/'private/campaigns/production-maps/31'
SCENE='31a31ee54536da1817aa36e0f0de2fd4d6e922c9896a86c23b077135a879f59c'
LIMITS='71929158e14db9d136dc8479b9861a2949fa35dc3886ff42f718779130170ed9'

def read(file,expected):
    require(Path(file).name==file)
    g.src.ensure_private(ROOT,True)
    path=ROOT/file
    g.src.ensure_private(path)
    raw=path.read_bytes()
    require(R.sha256(raw).hexdigest()==expected)
    obj=json.loads(raw,object_pairs_hook=g.src.unique)
    require(obj['permissions']==[] and obj['authority'] in ('authoring-only','offline-review-only'))
    return obj

def sources():
    scene=read('scene.json',SCENE)
    require(set(scene['pins'])=={'models.json','handoff.json','sockets.json','boundaries.json'})
    models,atlas,chairs,bounds=[read(n,scene['pins'][n]) for n in ('models.json','handoff.json','sockets.json','boundaries.json')]
    require(models['revision']==chairs['registration']==bounds['registration'])
    require(atlas['pins']['models']==scene['pins']['models.json'])
    limits=read('exceptions.json',LIMITS)
    require(limits['scene']==scene['revision'])
    return scene,models,limits,R.load(ROUTES,atlas['revision']),R.trusted('intro',R.INTRO)

def build():
    scene,models,limits,r,reader=sources()
    local={p['staged']:name for name,p in r['places'].items() if p['staged']}
    anchors={a['place']:a for a in models['models']}
    commands={z['id']:z for z in reader['routes']}
    routes={l['control']['route']:name for name,l in r['links'].items() if l['control']}
    require(local.keys()==anchors.keys() and commands.keys()==routes.keys() and len(local)==len(routes)==16)
    captures=defaultdict(list);taken=set();source_keys=set();buttons={};seen=Counter()
    for frame in scene['frames']:
        route=frame['route'];control=commands[route];back=frame['reverse']
        require(type(back) is bool and type(frame['portal']) is int and frame['portal']>=0)
        a,b=(control['to'],control['from']) if back else (control['from'],control['to'])
        start=anchors[a];end=anchors[b]
        require(a==frame['place'] and start['id']==frame['asset'] and end['id']==frame['goto'])
        name=routes[route];link=r['links'][name]
        require(link['basis']=='inferred' and link['control']['source']==R.seal(control))
        require({local[a],local[b]}=={link['a'],link['b']} and bool(control['needs'])==bool(link['gate']))
        fixed=[obj for obj in start['targets'] if obj['route']==route]
        # Two conditional directions are absent from the initial static model.
        require(len(fixed)==(0 if control['needs'] else 1))
        exception=limits['routes'].get(route)
        if exception:
            require(control['binding']==exception['binding'] and exception['authority']=='reader-required')
            require({p['id'] for p in exception['endpoints']}=={a,b})
            require(not exception['permits'] and exception['feet'] is None and
                    exception['physicalClearance'] is False and exception['tactical'] is False)
            seen[route]+=1
        key=(name,local[a])
        require(buttons.setdefault((frame['asset'],frame['portal']),key)==key)
        require(frame['receipt'] not in taken and frame['source'] not in source_keys)
        source_keys.add(frame['source']);taken.add(frame['receipt'])
        captures[key].append(R.seal(frame))
    require(len(taken)==82 and len(buttons)==len(captures)==32 and
            dict(seen)=={k:z['namedTransactions'] for k,z in limits['routes'].items()})
    rows={}
    for name,l in r['links'].items():
        for a,b in [(l['a'],l['b']),(l['b'],l['a'])]:
            frames=captures.pop((name,a),[])
            require(bool(l['control'])==bool(frames))
            reason='external-seam' if name in r['held'] else 'inferred'
            if frames:
                reason='reader-only' if l['control']['route'] in limits['routes'] else (
                     'discovery-required' if l['gate'] else 'staged')
            key=R.seal([ROUTES,name,a,b])
            rows[key]=dict(reverse=R.seal([ROUTES,name,b,a]),edge=R.seal(l),
                    origin=R.seal(r['places'][a]),destination=R.seal(r['places'][b]),
                    condition=l['gate'],status=reason,observed=frames)
    require(not captures and len(rows)==144)
    return dict(format='connection-scene.1',revision=r['revision'],inputs=[SCENE,LIMITS,ROUTES,R.INTRO],
                authority='comparison-only',permissions=[],rows=rows)

CONNECTION="5400ec9b049ec48c9f2dfa7f3078b83a1dac6db81796a1f6eefae9714b5adbd3"
def verified():
    return bound('connection-scene',CONNECTION)

class Audit:
    def __init__(self,revision):
        data=verified()
        require(revision==data['revision'])
        self._rows=data['rows']
    def inspect(self,key,role):
        require(role=='editor' and type(key) is str and key in self._rows)
        row=self._rows[key]
        return dict(key=key,opposite=row['reverse'],status=row['status'],observed=len(row['observed']),
                    pin=R.seal([CONNECTION,key,row]),permissions=[])
    def pair(self,first,other,role):
        for ticket in [first,other]:
            require(type(ticket) is dict and R.encode(ticket)==R.encode(self.inspect(ticket.get('key'),role)))
        require(first['key']==other['opposite'] and other['key']==first['opposite'])
        return dict(status=first['status'],permissions=[])
