"""Offline area-local observations across the registered map studies.

The independent reader manifests reuse some identifiers. A shared spelling,
a matching source frame or a grid split must never constitute a story seam.
"""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re

from atlas import g,require
from connection_graph import BASE,encode,private,seal
from connection_panels import assemble,ROUTES
from connection_records import load
from connection_scene import ROOT,verified,CONNECTION
from connection_obligations import STAGED

MATRIX='949adb9ade7bbc07e003da501858bdacd8a657586a3cae5d826cbdf704aab5e9'
REGIONAL='300dd58291dd7e6f036a954e6165097f8db5b255b767fc73b06a2e642e87cd94'
SCRIPT='1158c6eb9b091b16fc7ee5eba9a38a111edcb6eff12eb5d234154b8144a56496'
STUDY='c7932d0a3b92d872c9f23c7fc741c4fe470a2cdb7b129294f87bc0915e72a671'
THRESHOLDS='fbd926bf02d59c57eccb9bf62bbad06706cea09a76f53b8daba0c7d7ee971d26'
SPANS='a6315a26579365a2da0bffb39316caf1c6f16f2e4c1d464a61e7ed0dd3a012f0'
ATLAS='81d91b27369e9fd93b38d37834fc009a0bcae41cc04fdb43c22bdd34b5b2594b'
CONTROLS='d0dbec976ca6a9b6eae34053b633ddcf52165c98bb51f66c1ca6fbd9c9cbb271'
PARTITION='f641b000dcf1d1b7515b2030a442e3b3e0934e7bc10bbcdf052d3e45bdf76946'
HANDOFF='b6af9283eaeef95c968ba1a6ec952df8eb043e4ca2b5dbacb9ce5220cd8bdf0d'
TYPES=('places','routes','events','items','people','facts')


def raw(path,pin):
    path=path.absolute()
    require(path==path.resolve() and path.is_relative_to(BASE.parent))
    private(path)
    for d in path.parents:
        private(d,True)
        if d==BASE.parent:break
    data=path.read_bytes()
    require(sha256(data).hexdigest()==pin)
    return data


def pinned(path,pin):
    return json.loads(raw(path,pin),object_pairs_hook=g.src.unique)


def inputs():
    # Read the original two file declarations from the frozen control as
    # data. Do not execute the map generator or consult any other play.
    script=raw(ROOT.parent/'regional31.cjs',SCRIPT).decode()
    def input_record(pin):
        leaf,=re.findall(r"(?:json|file)\('([^']+)',\s*'"+pin+r"'\)",script)
        require(not Path(leaf).is_absolute())
        return pinned((ROOT.parent/leaf).resolve(),pin)
    area=input_record(STUDY)
    shape=input_record(THRESHOLDS)
    intro=pinned(ROOT.parent/'intro.andnd',STAGED)
    docs=[pinned(ROOT/(name+'.json'),pin) for name,pin in (
        ('regional',REGIONAL),('handoff',HANDOFF),('atlas',ATLAS),('controls',CONTROLS),
        ('partition',PARTITION),('spans',SPANS))]
    require(all(q['permissions']==[] and q['authority'] in ('authoring-only','offline-review-only') for q in docs))
    for name,pin in docs[0]['files'].items():
        require(Path(name).name==name)
        raw(ROOT/name,pin)
    return area,intro,shape,docs


def source_review(shape,docs):
    study,register,referral,controls,parts,spans=docs
    require(all(q['permissions']==[] and q['authority'] in ('authoring-only','offline-review-only') for q in docs))
    require(referral['controls']==parts['source']==CONTROLS and referral['partition']==PARTITION)
    require(controls['source']==SPANS and referral['scope']==parts['scope']==register['pins']['scope'])
    addresses=register['frames']
    grids=controls['grids']
    holds=referral['holds']
    require(len(grids)==29 and len(holds)==40 and not grids.keys()&holds.keys())
    require(set(controls['addresses'])==set(addresses) and (set(grids)|set(holds))<=addresses.keys())
    require(all(not r['permissions'] and r['surveyed'] is False and r['elevation'] is None for r in grids.values()))
    require(all(not r['permissions'] for r in holds.values()))
    for k,p in parts['parts'].items():
        require(k in grids and p['index']['surveyed'] is False and not p['index']['seams'])
        require(not p['permissions'] and not p['landings'] and not p['passages'] and p['elevation'] is None)
    physical=[]
    for panel in shape['panels']:
        frame,=[k for k,v in grids.items() if v['frame']==panel['fit']]
        require(spans['grids'][frame]['frame']==panel['fit'])
        physical.append(frame)
    require(len(set(physical))==2)
    # Reconcile the four real classes of directed claim against the exact
    # frozen obligation IDs. Preserve both directions even for held records.
    panel=assemble()
    matrix=pinned(BASE/('connection-'+MATRIX+'.json'),MATRIX)
    scene=verified()
    require(panel['revision']==matrix['revision']==register['revision']==scene['revision'])
    require(register['pins']['plates']==panel['parents'][-1])
    graph=load(ROUTES,panel['revision'])
    locations={k:d['frame'] for k,d in panel['placements'].items()}
    require(all(frame in grids for frame in locations.values()))
    require(not set(locations.values())&set(physical))
    regions={addresses[f]['region'] for f in locations.values()}
    require(not regions&{addresses[f]['region'] for f in physical})
    rows={}
    for link,entry in graph['links'].items():
        require(entry['basis']=='inferred')
        for inverse in [False,True]:
            x,y=('b','a') if inverse else ('a','b')
            start,end=entry[x],entry[y]
            key=seal(['hypothesis',[link,inverse]])
            obligation=matrix['rows'][key]
            claim=scene['rows'][seal([ROUTES,link,start,end])]
            require(obligation['source']==claim['edge']==seal(entry))
            require(obligation['expect']==dict(start=start,end=end,gate=entry['gate'],staged=bool(entry['control'])))
            require(obligation['script'] is None and obligation['owner']==22)
            require(claim['reverse']==seal([ROUTES,link,end,start]))
            require(claim['condition']==entry['gate'] and bool(claim['observed'])==bool(entry['control']))
            require((claim['status']=='external-seam')==(link in graph['held']))
            sides=[locations.get(start),locations.get(end)]
            rows[key]=dict(other=seal(['hypothesis',[link,not inverse]]),status=claim['status'],
                grids=[grids[f]['scope'] if f else None for f in sides],
                evidence=[seal(grids[f]) if f else None for f in sides],permissions=[])
    require(set(rows)=={k for k,v in matrix['rows'].items() if v['kind']=='hypothesis'})
    return dict(rows=rows,scope=physical,counts=Counter(grids[f]['scope'] for f in locations.values()),
                frameTypes=[Counter(register['owners'][register['aliases'][k]]['prior']
                                    for k in addresses[f]['keys']) for f in physical])


def edges(area,shape,study):
    require(study['permissions']==[] and study['authority'] in ('authoring-only','offline-review-only'))
    require(area['digest']==study['area'] and not area.get('journey') and not area.get('clock'))
    places={q['id'] for q in area['places']}
    routes={q['id']:q for q in area['routes']}
    require(len(routes)==len(area['routes'])==5 and len(places)==len(area['places'])==6)
    require(set(shape['rooms'])==places)
    require(shape['blocked']['fromRoom'] in places and shape['blocked']['floor'] not in places
            and shape['blocked']['key'] not in routes)
    directions={}
    mapped={(r['key'],r['fromRoom'],r['toRoom']):r for r in shape['routes']}
    require(len(mapped)==len(shape['routes'])==10)
    for e in study['edges']:
        token=(e['key'],e['from'],e['to'])
        r=routes[e['key']]
        require(e['displayOnly'] is True and e['feet'] is None and r['back'] and not r.get('needs'))
        require(set(token[1:])=={r['from'],r['to']} and len(set(token[1:]))==2)
        point=mapped.pop(token)
        require(e['p']==[v+.5 for v in point['start']] and e['q']==[v+.5 for v in point['end']])
        require(e['center']==[(x+y)/2 for x,y in zip(e['p'],e['q'],strict=True)])
        require(sum(abs(x-y) for x,y in zip(e['p'],e['q'],strict=True))==1)
        directions[token]=e
    require(not mapped)
    for (key,start,end),e in directions.items():
        back=directions[key,end,start]
        require((e['p'],e['q'],e['center'])==(back['q'],back['p'],back['center']))
    return directions


class Review:
    """Verify scoped editor receipts. A pair covers only the same study."""
    def __init__(self):
        area,intro,shape,docs=inputs()
        self.area,self.intro,self.shape=area,intro,shape
        self.citations=source_review(shape,docs)
        self.directions=edges(area,shape,docs[0])
        self._scope={}
        require(area['campaign']==intro['campaign'] and area['area']!=intro['area'] and area['digest']!=intro['digest'])
        for a in [area,intro]:
            basis=seal([a['campaign'],a['area'],a['digest'],a['revision']])
            for t in TYPES:
                for r in a[t]:
                    k=a['digest'],t,r['id']
                    require(k not in self._scope)
                    self._scope[k]=seal([basis,t,r['id'],r])
        self.revision=seal([REGIONAL,ATLAS,CONTROLS,PARTITION,HANDOFF,STUDY,THRESHOLDS,STAGED,
                            CONNECTION,MATRIX,self.citations,sorted(self._scope.values())])

    def inspect(self,area,kind,name):
        key=(area,kind,name)
        require(all(type(v) is str for v in key) and key in self._scope)
        return dict(area=area,kind=kind,identity=self._scope[key],revision=self.revision,permissions=[])

    def observe(self,origin,route,target):
        """Reject foreign claims before comparing any local names or labels."""
        for ticket,kind in [(origin,'places'),(route,'routes'),(target,'places')]:
            require(type(ticket) is dict and ticket.get('area')==self.area['digest']
                    and ticket.get('revision')==self.revision and ticket.get('kind')==kind)
        key,start,end=[next((name for (d,t,name),ident in self._scope.items()
            if ident==q.get('identity') and t==q['kind'] and d==q['area']),None)
            for q in (route,origin,target)]
        require((key,start,end) in self.directions)
        for q,n in ((route,key),(origin,start),(target,end)):
            require(encode(q)==encode(self.inspect(q['area'],q['kind'],n)))
        return dict(stamp=seal([self.revision,self.directions[key,start,end]]),
                    opposite=seal([self.revision,self.directions[key,end,start]]),
                    permissions=[],scope='reader-comparison-only',distance=None,tactical=False)
