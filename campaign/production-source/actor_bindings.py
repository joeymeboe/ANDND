"""Bind the independently keyed cast to explicit record-level rehearsals.

References, homonymous labels, beliefs, appearances and people remain separate.
Nothing here creates a real placement, traversal, encounter or permission.
"""
from collections import Counter,defaultdict

from atlas import L,g,require,pin,trusted,PINS
from atlas_identities import graph,inputs,key,PACKAGE,IDENTITIES
from atlas_assignments import ASSIGNMENTS,Index,FOLDER,SITES
from atlas_lexicon import norm
from atlas_effects import REGIONS
from atlas_ocr import seal
from roster_v2 import sources,BASE

RECORD='actor-cast-v1.json'
INTRO='046f34b9045df75fdc67c74b44e1533a72939af1935896235164da1a81c2c452'
SPEAKERS='cc970d6a390f63f42f2b57f3b9b2d88df22a30f65011c7c126931c80877a2d5b'
digest=g.checksum

def build():
    review=sources()
    units,layout,_=L.inputs()
    package,_,_,_=inputs()
    by={x['id']:x for x in package}
    ids={k:key(x['kind'],k) for k,x in by.items()}
    typed=graph()['records']
    places=Index(layout['revision'])
    assignments=g.read(FOLDER/'assignments.json')
    require(g.digest(FOLDER/'assignments.json')==ASSIGNMENTS and not assignments['permissions'])
    original=trusted('actor-sites-v1',SITES)
    declarations=assignments['declarations']
    entries=typed['entries']
    encounters=[]
    people=[]
    location={}
    def ref(x,k,kind):
        require(k in x['refs'] and by[k]['kind']==kind and ids[k] in entries[ids[x['id']]]['uses'])
        require(ids[x['id']] in entries[ids[k]]['usedBy'])
        return ids[k]
    def base(x):
        ident=ids[x['id']]
        require(x['access']=='gm' and bool(x['evidence']) and digest(x)==entries[ident]['source'])
        return dict(id=ident,source=digest(x),proof=entries[ident]['citations'])
    def site(x,k):
        p=ref(x,k,'place')
        other=by[k]
        require(other['data']['traversable'] is True)
        where=assignments['places'].get(p)
        if p not in location:
            location[p]={**base(other), 'map':None}
            if where:
                label=places.project('cast-citation',where['figure'],where['tag'])
                require(label['place']==p and label['permissions']==[])
                location[p]['map']=digest(label)
        return p

    # Join only the declaration signed by the register and the exact local
    # citation. The display name alone is not a global identifier.
    references=defaultdict(list)
    for batch in original['groups'].values():
        for page in batch:
            for row in page['sites']:
                m=assignments['references'].get(row['id'])
                if not m or not m['declaration']:continue
                owner=m['declaration']
                require(digest(row)==m['source'] and m['supported'] and m['unit']==page['unit'])
                words=units[page['unit']]['text']
                evidence=row['evidence']
                token=pin(norm(words[evidence['start']:evidence['end']]))
                require(owner in typed['names'][token])
                references[owner].append(dict(site=row['id'],unit=m['unit'],token=token,source=m['source']))
    for x in package:
        kind=x['kind']
        if kind not in ('npc','encounter'):continue
        d=x['data'];ident=ids[x['id']]
        require(declarations[ident]['kind']==kind)
        at=None;claim=None;shared=[]
        if 'at' in d:
            at=site(x,d['at'])
            shared=sorted(set(x['evidence'])&set(by[d['at']]['evidence']))
            require(shared)
            if at in assignments['places']:
                require(declarations[ident]['place']==at)
                claim,=[v for v,q in assignments['associations'].items() if q['id']==ident]
                q=assignments['associations'][claim]
                require(q['kind']==kind and q['place']==at and q['source']==digest(x) and q['shared']==shared)
                require(claim in assignments['places'][at]['associations'])
            else:require(dict(id=ident,reason='no-figure-join') in assignments['holds'])
        else:
            require(kind=='npc' and dict(id=ident,reason='no-explicit-place') in assignments['holds'])
        head=dict(**base(x),at=at,placement=claim,shared=shared)
        if kind=='encounter':
            members=[ref(x,v,'npc') for v in d['participants']]
            require(claim and members==q['participants'] and len(set(members))==len(members))
            require(type(d['count']) is int and d['count']>0 and (not members or len(members)==d['count']))
            require(all(by[v]['data']['at']==d['at'] for v in d['participants']))
            require(all(type(d[k]) is str and d[k] for k in ('subject','trigger','resolution')))
            encounters.append(dict(**head,count=d['count'],participants=members,trigger=digest(d['trigger']),
                    subject=digest(d['subject']),resolution=digest(d['resolution']),combat=None))
            continue
        attrs={}
        links={}
        for field,value in d.items():
            if field=='at':continue
            attrs[field]=digest(value)
            if type(value) is str and value in by:links[field]=ref(x,value,by[value]['kind'])
            if field in ('parents','triggers'):
                links[field]=[ref(x,v,'npc' if field=='parents' else 'place') for v in value]
        require(bool(attrs) and 'name' in attrs)
        people.append(dict(**head,traits=attrs,links=links,references=references[ident],
                    absent=d.get('living') is False and 'appearance' in d and d['appearance'] is None))
    require(set(declarations)=={ids[x['id']] for x in package if x['kind'] in ('npc','faction','encounter')})
    require(len(people)==11 and len(encounters)==8)
    # The reader has two exact names that are also different actors' aliases.
    # Require co-cited placement, a distinct representation link and creator.
    g.src.ensure_private(g.INTRO/'outcome.json')
    require(g.digest(g.INTRO/'outcome.json')==INTRO and digest(review['intro'])==SPEAKERS)
    area=g.read(g.INTRO/'outcome.json')
    actors={x['id']:x for x in people}
    speakers=[]
    for speaker in area['people']:
        place,=[v for v in review['intro']['places'] if speaker['id'] in v['people'] and v['id']==speaker['at']]
        loc=place['source']
        unit,=[k for k,v in units.items() if v['pdf']==loc['pdf'] and v['pin']==loc['hash']]
        require(units[unit]['text'].startswith(loc['cue'],loc['offset']))
        matches=[x for x in package if x['kind']=='npc' and any(norm(x['data'].get(k,''))==norm(speaker['name'])
                for k in ('name','alias'))]
        exact,=[x for x in matches if unit in actors[ids[x['id']]]['shared'] and x['data']['name']==speaker['name']]
        identity=ids[exact['id']]
        other,=[x for x in matches if x!=exact]
        linked=actors[identity]['links']
        require(other['data']['alias']==speaker['name'] and identity!=ids[other['id']]==linked['represents'])
        require('creator' in linked and linked['creator']!=identity and 'believes' in linked)
        speakers.append(dict(actor=identity,other=ids[other['id']],at=actors[identity]['at'],
                          source=digest(speaker),location=digest(loc),unit=unit,message=digest(speaker['text']),
                          reader=digest(speaker['id'])))
    require(len(speakers)==len({v['actor'] for v in speakers})==2)
    events=[x for x in package if x['kind']=='event']
    start,=[x for x in events if 'subjects' in x['data'] and 'followup' in x['data']]
    d=start['data']
    begin=dict(**base(start),at=site(start,d['at']),anyOf=list(map(digest,d['anyOf'])),
            subjects=[ref(start,n,'npc') for n in d['subjects']],followup=ref(start,d['followup'],'event'),
            reveal=digest(d['reveal']),binding=digest(d['binding']))
    require(all(actors[n]['at']==begin['at'] and actors[n]['links']['manifestation']==begin['id']
                for n in begin['subjects']))
    follow=by[d['followup']];f=follow['data'];dismiss=f['dismiss']
    rules=trusted('rules',PINS['rules'])
    region=trusted('regions-v2',REGIONS)
    def fits(q):
        if q['unit'] not in follow['evidence'] or len(q['checks'])!=1:return False
        c=q['checks'][0]
        return (q['scope']=='flag' and c['kind']=='skill' and c['dc']==dismiss['dc'] and
                norm(c['skill']) in norm(dismiss['action']) and norm(c['ability']) in norm(dismiss['action']))
    assessment,=[q for q in region['tests'] if fits(q)]
    entry,=[v for v in rules['entries'] if v['id']==assessment['id']]
    require(entry['checks']==assessment['checks'] and entry['all']==assessment['requires'])
    require(not any(entry[k] for k in ('linked','variantGate','margin','advantage')))
    require(entry['passFlag']==assessment['passBranch'] and not assessment['failBranch'])
    test=dict(action=digest(dismiss['action']),dc=dismiss['dc'],decision=assessment['id'],record=assessment['record'],
              check=assessment['checks'][0],requires=assessment['requires'],source=digest(assessment))
    attempt=dict(**base(follow),at=site(follow,f['at']),trigger=digest(f['trigger']),
          attemptBy=[ref(follow,n,'npc') for n in f['attemptBy']],permanent=ref(follow,f['permanent'],'event'),
          control=digest(f['control']),renewal=digest(f['renewal']),dismiss=test)
    require(attempt['at']==begin['at'] and attempt['attemptBy']==begin['subjects'])
    finish=by[f['permanent']];pairs=[]
    for m in finish['data']['matches']:
        subject=ref(finish,m['subject'],'npc')
        item=by[m['carry']]
        dest=site(finish,m['destination'])
        require(actors[subject]['links']['rest']==dest)
        pairs.append(dict(subject=subject,carry=ref(finish,m['carry'],'item'),destination=dest))
    require(len(pairs)==len({x['carry'] for x in pairs})==len({x['destination'] for x in pairs})==2)
    require({x['subject'] for x in pairs}==set(begin['subjects']))
    release=dict(**base(finish),matches=pairs)
    # Only this event declares both the location and the trigger action
    # independently of a character's name. It is the same subject at either.
    watch,=[x for x in events if 'triggers' in x['data'] and 'guard' in x['data']]
    d=watch['data'];subject=ref(watch,d['subject'],'npc')
    trigger=dict(**base(watch),actor=subject,guard=digest(d['guard']),result=digest(d['investigate']),
            triggers=[dict(at=site(watch,row['at']),action=digest(row['action'])) for row in d['triggers']])
    require(actors[subject]['links']['sharedState']==trigger['id'] and not actors[subject]['at'])
    require(set(actors[subject]['links']['triggers'])=={x['at'] for x in trigger['triggers']})
    initial,=[x for x in package if x['kind']=='npc' and 'awakens' in x['data']]
    d=initial['data']
    wake=dict(actor=ids[initial['id']],at=site(initial,d['at']),initial=digest(d['initial']),
              alternatives=list(map(digest,d['awakens'])),recognition=digest(d['recognition']),limit=digest(d['limit']))
    return dict(format=1,authority='isolated-rehearsal',permissions=[],revision=layout['revision'],
         origins=[PACKAGE,IDENTITIES,ASSIGNMENTS,SITES,INTRO,SPEAKERS,REGIONS,PINS['rules']],
         places=list(location.values()),actors=people,encounters=encounters,speakers=speakers,
         chain=dict(begin=begin,attempt=attempt,release=release),watch=trigger,wake=wake)
