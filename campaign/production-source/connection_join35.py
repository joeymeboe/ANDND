"""Read-only dependency comparison for two isolated, signed-off reader studies."""
from collections import defaultdict
from atlas import g,require
from atlas_rulebook import bound
import intro_links as L
import intro_reference as I
import connection_scene as C
import seam_review as S

GEOMETRY='f712b8060cfaef1a6ef5b5443b929d5180b603a397cd0d0c175d6a53f7d69859'
NAME='connection-join35'
INPUTS=[I.DIGEST,L.DIGEST,GEOMETRY,S.STUDY,S.STAGED,S.REGIONAL,C.CONNECTION,C.ROUTES]

def possible(area):
    """Least fixed point over local prerequisites, NOT a playable path solver."""
    people={r['id']:r['at'] for r in area['people']}
    places={r['id'] for r in area['places']}
    facts={r['id'] for r in area['facts']}
    actions={};sources={};uses=defaultdict(list);arcs={}
    require(len(people)==len(area['people']) and set(people.values())<=places)
    require(area['entry'] in places and len(facts)==len(area['facts']))
    for e in area['events']+([dict(area['encounter'],id=None,on='victory',fact=area['encounter']['victoryFact'])]
                             if 'encounter' in area else []):
        site=people.get(e.get('person')) if 'person' in e else e['at']
        require(site in places and e['id'] not in actions)
        if 'fact' in e:
            require(e['fact'] in facts and e['fact'] not in sources)
            sources[e['fact']]=e['id']
        actions[e['id']]=(site,set(e.get('needs',[])),e.get('fact'))
        for v in e.get('needs',[]):uses[v].append(('events',e['id']))
    for q in area['routes']:
        a=q['from'];b=q['to'];needs=set(q.get('needs',[]))
        require(a in places and b in places and a!=b and type(q['back']) is str and q['back'].strip())
        for v in needs:uses[v].append(('routes',q['id']))
        for x,y in ([(a,b),(b,a)] if q['back'] else [(a,b)]):
            k=(q['id'],x,y);require(k not in arcs)
            arcs[k]=needs
    require(set(sources)==facts and uses.keys()<=facts)
    reached={area['entry']};seen=set();fired=set();covered=set()
    while True:
        was=len(seen)+len(reached)
        for ident,(site,needs,award) in actions.items():
            if site in reached and needs<=seen:
                fired.add(ident)
                if award is not None:seen.add(award)
        for k,needs in arcs.items():
            if k[1] in reached and needs<=seen:
                reached.add(k[2]);covered.add(k)
        if len(reached)+len(seen)==was:break
    require(reached==places and seen==facts and fired==actions.keys() and covered==arcs.keys())
    return sources,uses,arcs

def build():
    manifest=bound(I.NAME,I.DIGEST)
    rev=manifest['revision'];scene=manifest['scene'];I.accept(manifest,rev,scene)
    spatial=C.read('intro-geometry35.json',GEOMETRY)
    require(spatial['source']==I.DIGEST and spatial['links']==L.DIGEST and spatial['scene']==scene
            and spatial['revision']==rev and spatial['limits']==manifest['limits'])
    source=L.References(manifest,rev,scene)
    require(spatial['keys'].keys()==manifest['keys'].keys() and spatial['controls'].keys()==manifest['controls'].keys())
    require(spatial['assets'].keys()==manifest['assets'].keys())
    for key,z in spatial['keys'].items():
        require(not z['permissions'] and z['citations']==source.citations('map-citations',key))
        require([w['receipt'] for w in z['marks']]==[g.checksum(t) for t in manifest['keys'][key]['observations']])
    require(all(not u['permissions'] and not u['assigned'] for u in spatial['assets'].values()))
    for k,z in spatial['landings'].items():
        require(spatial['landings'][z['target']]['target']==k and z['feet'] is None and not z['permissions'])
    book=S.Review()
    direction={};registries={};refs={}
    for area in (book.area,book.intro):
        digest=area['digest']
        def scoped(t,n):return book.inspect(digest,t,n)['identity']
        sources,uses,arcs=possible(area)
        for q in area['facts']:
            key=scoped('facts',q['id'])
            cause=sources[q['id']]
            refs[key]=dict(area=digest,producer=scoped('events',cause) if cause is not None else g.checksum([digest,area['encounter']]),
                    readers=[scoped('people',n) for n in q['knows']],
                    consumers=[scoped(t,n) for t,n in uses[q['id']]],permissions=[])
        registries[digest]={t:[scoped(t,v['id']) for v in area[t]] for t in S.TYPES}
        for (name,a,b),needs in arcs.items():
            route=scoped('routes',name);src=scoped('places',a);dest=scoped('places',b)
            key=g.checksum([INPUTS,digest,route,src,dest])
            back=g.checksum([INPUTS,digest,route,dest,src]) if (name,b,a) in arcs else None
            if area is book.intro:
                ident,=[i for i,c in manifest['controls'].items() if (c['control'],c['origin'],c['destination'])==(name,a,b)]
                ctrl=spatial['controls'][ident];opposite=spatial['controls'][ctrl['reverse']]
                require(not ctrl['permissions'] and ctrl['feet'] is None and ctrl['reference']==g.checksum(manifest['controls'][ident]))
                require(ident==opposite['reverse'] and ctrl['status']==opposite['status'])
                require(bool(needs)==(ctrl['status']=='discovery-required'))
                if ctrl['status']=='staged':
                    require(ctrl['reviewAnchors'] and ctrl['reviewAnchors'][::-1]==opposite['reviewAnchors'])
                else:require(ctrl['reviewAnchors'] is opposite['reviewAnchors'] is None)
                evidence=g.checksum([ident,ctrl]);status=ctrl['status']
            else:
                obs=book.observe(book.inspect(digest,'places',a),book.inspect(digest,'routes',name),book.inspect(digest,'places',b))
                require(not obs['permissions'] and obs['distance'] is None)
                evidence=obs['stamp'];status='isolated-study'
            direction[key]=dict(area=digest,origin=src,destination=dest,route=route,reverse=back,
                 needs=sorted(scoped('facts',f) for f in needs),evidence=evidence,status=status,permissions=[])
    require(len(direction)==42 and all(direction[q['reverse']]['reverse']==i for i,q in direction.items()))
    prior=C.verified()['rows']
    require(len(prior)==144 and manifest['controls'].keys()=={i for i,r in prior.items() if r['observed']})
    omitted={i:dict(origin=r['origin'],destination=r['destination'],opposite=r['reverse'],
               condition=r['condition'],reason=r['status'],proof=g.checksum(r),permissions=[])
             for i,r in prior.items() if not r['observed']}
    return dict(format='connection-join.1',inputs=INPUTS,scene=scene,revision=rev,study=book.revision,
                areas=registries,dependencies=refs,directions=direction,excluded=omitted,permissions=[],
                shared=[],authority='comparison-only')

def verified():return bound(NAME,DIGEST)

class Review:
    def __init__(self,revision,scene,study):
        d=verified()
        require(d['inputs']==INPUTS and (revision,scene,study)==(d['revision'],d['scene'],d['study']))
        self._directions=d['directions']
    def compare(self,role,area,route,start,stop,observed):
        require(role=='editor' and all(type(k) is str for k in (area,route,start,stop)))
        token=g.checksum([INPUTS,area,route,start,stop])
        require(token in self._directions)
        row=self._directions[token]
        require(type(observed) is list and all(type(x) is str for x in observed) and observed==row['needs'])
        return dict(proof=g.checksum([DIGEST,token,row]),opposite=row['reverse'],status=row['status'],
                    distance=None,eligibility=None,permissions=[])
DIGEST='b9d98367d2e7ec1044da4c15d3e2586ba7b37497ed5c9e78134962489ece51ac'
