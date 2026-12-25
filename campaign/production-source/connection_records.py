"""Typed source comparisons and isolated route rehearsal.

The route rows in this edition are all marked inferred. They are never used
to unlock a passage in a reader, to assign physical seats or to issue travel
permission. An independently supplied authority has to attest each individual
comparison on both sides of confirmation.
"""
from collections import defaultdict
from hashlib import sha256
import json
import re

from atlas import L, PINS, g, trusted, require
from atlas_identities import graph, inputs, key, IDENTITIES, PACKAGE
from atlas_assignments import Index, ASSIGNMENTS
from connection_graph import BASE, private, seal, encode
from outcome_program import checked

INTRO=PINS['intro']
PROGRAM='da32bcdc43c4e85b7aa7c9a9184b7135a66c02ecec271cdf55e13cfe74b5648c'
PARENTS=(IDENTITIES,ASSIGNMENTS,PACKAGE,INTRO,PROGRAM)


def program(revision):
    proof=checked(BASE/'outcome-program.json',PROGRAM)
    require(proof['revision']==revision and proof['authority']=='explicit-review-only' and
            proof['permissions']==[] and proof['package']==PACKAGE and
            proof['parents']['assignments']==ASSIGNMENTS and proof['parents']['identities']==IDENTITIES)
    return proof


def compile_index():
    units,layout,_=L.inputs()
    source=graph()
    edition=layout['revision']
    assignment=Index(edition)
    assigned=assignment._index
    require(not source['permissions'] and not assigned['permissions'] and
            source['revision']==edition and assigned['authority']=='citation-only')
    raw=inputs()[0]
    by={x['id']:x for x in raw}
    records=source['records']['entries']
    ids={k:key(r['kind'],k) for k,r in by.items()}
    require(set(ids.values())==set(records) and len(raw)==len(records))
    for k,r in by.items():
        row=records[ids[k]]
        require(r['access']=='gm' and g.checksum(r)==row['source'] and r['kind']==row['kind'])
        require(all(x in units and units[x]['approval']=='withheld' for x in r['evidence']))
        require(set(row['uses'])=={ids[t] for t in r['refs']})
        for ref in row['uses']:
            require(ids[k] in records[ref]['usedBy'])
    intro=trusted('intro',INTRO)
    require(intro['authority']=='offline-review-only')
    local={ids['place.'+p['id']]:p for p in intro['places']}
    controls={p['binding']:p for p in intro['routes']}
    require(len(local)==len(controls)==16)
    places={}
    policies={}
    links={}
    items={}
    encounters={}
    residents={}
    for k,r in by.items():
        if r['kind']!='place':
            continue
        place=ids[k]
        d=r['data']
        reg=assigned['places'].get(place)
        if reg:
            mapref=assignment.project('map-citation',reg['figure'],reg['tag'])
            require(mapref['place']==place and not mapref['permissions'] and
                    reg['unit'] in r['evidence'] and reg['level']==g.checksum(d['level']))
        if place in local:
            require(local[place]['mapKey']==(reg and reg['tag']))
        require(type(d['traversable']) is bool)
        places[place]=dict(level=seal(d['level']),source=records[place]['source'],
            explicit=r['basis']=='explicit',traversable=d['traversable'],assignment=reg and seal(reg),
            staged=local[place]['id'] if place in local else None)
    require(assigned['places'].keys()<=places.keys())
    for k,r in by.items():
        ident=ids[k]
        if r['kind']=='rule' and 'gate' in r['data']:
            d=r['data']
            require(r['basis']=='explicit' and d['condition'] and set(d['related'])==set(r['refs']))
            require((d['dc'] is None)==(d['skill'] is None))
            policies[ident]=dict(source=records[ident]['source'],condition=seal(d['condition']),
                related=[ids[n] for n in d['related']],check=None if d['dc'] is None else seal([d['dc'],d['skill']]))
        if r['kind'] not in ('item','npc','encounter'):
            continue
        loc=r['data'].get('at')
        if not loc:
            require(r['kind']=='npc')
            continue
        site=ids[loc]
        require(site in places and site in records[ident]['uses'])
        if places[site]['assignment'] is None:
            require(r['kind']=='npc')
            continue
        match,=[(name,x) for name,x in assigned['associations'].items() if x['place']==site and x['id']==ident]
        name,association=match
        require(association['trigger']=='unresolved' and association['coordinates'] is None and
                association['source']==records[ident]['source'] and association['kind']==r['kind'])
        row=dict(site=site,association=name,source=records[ident]['source'])
        if r['kind']=='item':
            items[ident]=row
        elif r['kind']=='encounter':
            encounters[ident]=row
        else:
            residents[ident]=row
    held=[]
    for k,r in by.items():
        if r['kind']!='route':
            continue
        d=r['data']
        # Even open, two-way routes have no authorized transit contract.
        require(r['basis']=='inferred' and d['twoWay'] is True and d['distanceFt'] is None and d['sight'] is None)
        require(set(r['refs'])=={d['start'],d['end']}|({d['rule']} if 'rule' in d else set()))
        name=ids[k]
        start,end=ids[d['start']],ids[d['end']]
        require(start!=end and all(places[x]['traversable'] for x in (start,end)))
        shared=set(r['evidence'])&set(by[d['start']]['evidence'])&set(by[d['end']]['evidence'])
        require(shared)
        gate=ids.get(d.get('rule'))
        require((gate is None)==(d['gate']=='open'))
        if gate:
            require(gate in policies and by[d['rule']]['data']['gate']==d['gate'])
        binding=None
        if start in local and end in local:
            control=controls.pop(k)
            require({control['from'],control['to']}=={local[start]['id'],local[end]['id']})
            require(bool(control['needs'])==bool(gate))
            binding=dict(route=control['id'],source=seal(control),needs=seal(control['needs']))
        elif (start in local)!=(end in local):
            require(d in intro['deferred'].values())
            held.append(name)
        links[name]=dict(a=start,b=end,gate=gate,source=records[name]['source'],
            common=sorted(units[u]['pin'] for u in shared),basis='inferred',
            control=binding,mode=seal(d['mode']),additional=seal(d['also']) if 'also' in d else None)
    require(not controls and len(held)==len(intro['deferred'])==2)
    require(len({frozenset((r['a'],r['b'])) for r in links.values()})==len(links)==72)
    require(set(policies)=={r['gate'] for r in links.values() if r['gate']})
    q,=[r for r in raw if r['kind']=='quest']
    quest=q['data']
    require(q['basis']=='explicit' and quest['entry']=='place.'+intro['entry'])
    require(set(q['refs'])=={quest['entry'],quest['access'],quest['decision'],quest['complete'],*quest['choices']})
    access=by[quest['access']]['data']
    decision=by[quest['decision']]['data']
    complete=by[quest['complete']]['data']
    require(quest['choices']==decision['branches'] and complete['quest']==q['id'] and
            all(by[x]['data']['next']==quest['complete'] for x in quest['choices']))
    require(all(ids[item] in items for item in access['anyOf']))
    tied,=[route for route,row in links.items() if row['gate'] and ids[quest['access']] in policies[row['gate']]['related']]
    require((links[tied]['a'],links[tied]['b'])==(ids[access['search']],ids[access['destination']]))
    spine=dict(id=ids[q['id']],entry=ids[quest['entry']],decision=ids[quest['decision']],
        choices=[ids[x] for x in quest['choices']],access=ids[quest['access']],complete=ids[quest['complete']],
        branchAt=ids[decision['at']],finishAt=ids[complete['destination']],search=ids[access['search']],
        destination=ids[access['destination']],descend=ids[access['descend']],tied=tied,
        items=[ids[x] for x in access['anyOf']],source=records[ids[q['id']]]['source'])
    events=program(edition)
    require(not set(links)&events['records'].keys())
    require(all(spine[field]==events['quest'][field] for field in
                ('id','entry','access','decision','choices','complete')))
    require(all(spine[field]==events['access'][field] for field in ('search','destination','descend')))
    require(spine['items']==events['access']['anyOf'] and spine['branchAt']==events['decision']['at']
            and spine['finishAt']==events['complete']['destination'])
    for table in (items,residents,encounters):
        for ident,r in table.items():
            event=events['records'][ident]
            require(event['source']==r['source'] and event['terms']['at']==r['site'])
            require(any(e['id']==r['association'] and e['place']==r['site'] for e in event['assignments']))
    for ident,r in policies.items():
        event=events['records'][ident]
        require(event['source']==r['source'] and event['terms']['related']==r['related'])
    return dict(format='andnd.route-review.1',permissions=[],authority='authoring-only',revision=edition,
        parents=list(PARENTS),places=places,links=links,policies=policies,items=items,encounters=encounters,
        residents=residents,held=sorted(held),quest=spine)


def load(expected,edition):
    require(type(expected) is str and re.fullmatch('[a-f0-9]{64}',expected))
    private(BASE,True)
    path=BASE/('connection-'+expected+'.json')
    private(path)
    raw=path.read_bytes()
    require(0<len(raw)<500000 and sha256(raw).hexdigest()==expected)
    catalog=json.loads(raw)
    require(encode(catalog)==raw and catalog['authority']=='authoring-only' and catalog['permissions']==[] and
        catalog['format']=='andnd.route-review.1' and catalog['revision']==edition and catalog['parents']==list(PARENTS))
    return catalog


def push(index,at,route):
    link=index['links'].get(route)
    require(link and at in (link['a'],link['b']))
    return link['b'] if at==link['a'] else link['a']


def shortest(index,origin,enabled):
    """Diagnostic graph distances in hops. No cost or clearance is assumed."""
    require(index['places'][origin]['traversable'] and set(enabled)<=index['policies'].keys())
    edges=defaultdict(list)
    for name,row in index['links'].items():
        if row['gate'] is not None and row['gate'] not in enabled:
            continue
        for side in ('a','b'):
            edges[row[side]].append(name)
    queue=[origin]
    paths={origin:[]}
    for place in queue:
        for route in sorted(edges[place]):
            target=push(index,place,route)
            if target not in paths:
                paths[target]=paths[place]+[route]
                queue.append(target)
    return paths
