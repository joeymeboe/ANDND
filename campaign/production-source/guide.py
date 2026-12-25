"""Read-only source reconciliation. Only private, non-playable review outputs."""
from collections import Counter, defaultdict
import csv
from hashlib import sha256
import os
from pathlib import Path
import re
import tempfile

from campaign.conversion import compile as src, batches

P = src.PRIVATE.parent
WORK = P / 'production-source'
INTRO = P / 'stage7/interior'
STAGE = src.STAGE
SOURCE = src.SOURCE
require = src.require
read = src.read
digest = src.digest
encode = src.encoded
checksum = batches.fingerprint
# One pin covers the independent inventory, rehearsals, strips' parent records
# and unchanged Stage 7 fixture revision. No play data or setup is required.
BASIS = 'd3bd04845427f92aadd1fc77c3843a8a562667a5926cd5117d5fadede5119eff'
EXTRA = 'b45fa01960a43e333789c38391995efc032e14615e6e3391f68ee667a331c76d'
PARTS = ('a','b','c','d','variants')
CANDIDATE = re.compile(r'\b(?:DC (\d\d?) (Strength|Dexterity|Wisdom|Intelligence|Charisma|Constitution)'
                       r'(?: \(([A-Za-z ]+)\))? (check|saving throw)|'
                       r'passive Wisdom \(Perception\) score of (\d\d?) or higher)\b')
MARKERS = {
    'condition': r'\b(?:if|unless|until|otherwise|only when)\b',
    'delayed': r'\b(?:at the (?:start|end) of|after \d+|each time)\b',
    'revelation': r'\b(?:notice|learns?|reveals?|secret door|hidden compartment)\b',
    'table': r'\b(?:roll on|consult|following) (?:the |this )?(?:\w+ ){0,6}table\b',
    'dependency': r'\b(?:appendix [a-z]|chapter \d+|see area \w+)\b',
    'outcome': r'\b(?:on a failed|on a successful|on a failure|on a success)\b',
}


def publish(name, data):
    require(name in {'intro','regions','profiles','citations','coverage','rehearsal','rules','anchors','layout','roster'})
    src.ensure_private(WORK, True)
    out = WORK / (name + '.json')
    if out.exists() or out.is_symlink():
        src.ensure_private(out)
    with tempfile.NamedTemporaryFile(dir=WORK, delete=False) as temp:
        try:
            temp.write(encode(data))
            temp.flush()
            os.fsync(temp.fileno())
            os.replace(temp.name, out)
        finally:
            Path(temp.name).unlink(missing_ok=True)
    require(read(out)==data)
    src.ensure_private(out)


def sources():
    src.ensure_private(WORK, True)
    src.ensure_private(WORK/'review.json')
    files = [SOURCE/k for k in ['inventory.tsv','illustrations.tsv','page-baseline.tsv','references.tsv']]
    files += [STAGE/'queue/visual-pins.json']
    files += [INTRO/k for k in ('outcome.json','outcome.andnd','review.json','qualification.json',
                               'consequence.json','journey.json')]
    files += [WORK/'review.json',src.PRIVATE/'review.json']
    files += [src.PRIVATE/k/'review.json' for k in PARTS]
    files += [src.PRIVATE/k/'conditions.json' for k in PARTS[:-1]]
    require(checksum([digest(f) for f in files])==BASIS)
    for rel,pin in read(STAGE/'queue/visual-pins.json').items():
        require(Path(rel).name==rel or Path(rel).parent==Path('render'))
        require(digest(STAGE/'queue'/rel)==pin)
    pilot,queue,prior=src.intake()
    src.compile_reviews(pilot,queue,prior)
    reg=read(STAGE/'register.json')
    index=read(STAGE/'index.json')
    require(digest(STAGE/'register.json')==queue['stock'] and digest(STAGE/'index.json')==queue['index'])
    for name in PARTS:
        batches.sealed(src.PRIVATE/name,'review')
    return queue, reg, index, read(WORK/'review.json')


def table(path):
    with path.open(encoding='utf-8') as f:
        return list(csv.DictReader(f,delimiter='\t'))


def inventory(reg, index, queue):
    units=reg['units']
    baseline=table(SOURCE/'page-baseline.tsv')
    secondary=table(SOURCE/'inventory.tsv')
    reading=table(SOURCE/'reading/pages.tsv')
    pages=[r for r in secondary if r['kind']=='page']
    require(len(units)==len(index)==len(baseline)==len(reading)==len(pages)==258)
    require({r['unit'] for r in pages}==set(units))
    keys, figures=Counter(), Counter()
    for n,(old,review,row) in enumerate(zip(baseline,reading,index),1):
        k=f'u.pdf{n:03}'
        u=units[k]
        require(k==old['unit']==review['unit'] and int(old['pdf'])==n==int(review['pdf'])==row['pdf']==u['pdf'])
        section=reg['sections'][u['owner']]
        require(section['first']<=n<=section['last'] and row['fingerprint']==u['pageText'])
        if k in queue['pages']:
            item=queue['pages'][k]
            require(u['owner']==item['owner'] and not item['active'] and not item['approved'])
        for key in u['keys']:
            require(reg['keys'][key]['page']==n)
            keys[key]+=1
        figures.update(u['figures'])
    require(keys==Counter({k:1 for k in reg['keys']}))
    require(len(reg['illustrations'])==len(table(SOURCE/'illustrations.tsv')))
    expected={k:1 for k,v in reg['illustrations'].items() if v['review']!='off-volume.deferred'}
    require(figures==Counter(expected))
    return {'pages':len(pages),'priorInventory':len(secondary),'keys':len(keys),'figures':len(figures),
            'outsideVolume':len(reg['illustrations'])-len(figures),'sections':len(reg['sections']),
            'priorReview':dict(Counter(u['review'] for u in units.values()))}


def scan(text):
    """Fixed syntax gives candidates. Only an exact, separately reviewed match can be bound."""
    hits=[]
    for m in CANDIDATE.finditer(text):
        dc,ability,skill,kind,passive=m.groups()
        if passive:
            test=dict(kind='passive',ability='wis',skill='Perception',dc=int(passive))
        else:
            test=dict(kind='save' if kind=='saving throw' else 'skill' if skill else 'ability',
                      ability=ability[:3].lower(),dc=int(dc))
            if skill:
                test['skill']=skill
        expected=1<=test['dc']<=30 and (
            'skill' not in test or test['skill'] in batches.SKILLS.get(test['ability'],set()))
        hits.append(dict(offset=m.start(),cue=m.group(),check=test,canonical=bool(expected),
                         reviewed=None))
    return hits


def cited(reference, texts, reg):
    n=reference['pdf']
    require(n in texts and reference['hash']==reg['units'][f'u.pdf{n:03}']['pageText'])
    if reference.get('map'):
        require(reg['units'][f'u.pdf{n:03}']['figures'])
        return
    i,needle=reference['offset'], reference['cue']
    require(type(i) is int and i>=0 and needle and texts[n].startswith(needle,i))


def add_decisions(reg, texts, units):
    prior=src.review()['rows']
    rows=list(prior)
    for group in PARTS:
        rows.extend(read(src.PRIVATE/group/'review.json')['rows'])
    occupied=set()
    for r in rows:
        n,k=r['pdf'],r['id']
        expected=src.check_cue(r['check'])
        cited(dict(pdf=n,offset=r['offset'],cue=expected,hash=r['pageHash']),texts,reg)
        ref=src.PRIVATE/'inspection'/f'p{n:03}.png' if r in prior else (
            src.PRIVATE/('variants' if k.startswith('v') else k[0])/'inspection'/(k+'.png'))
        src.ensure_private(ref)
        require(digest(ref)==r['stripHash'])
        item=units[f'u.pdf{n:03}']
        matches=[x for x in item['checks'] if x['offset']==r['offset']]
        require(len(matches)==1 and matches[0]['check']==r['check'] and matches[0]['canonical'])
        require((n,r['offset']) not in occupied and k not in item['bindings'])
        occupied.add((n,r['offset']))
        matches[0]['reviewed']=k
        item['bindings'].append(k)
    require(len(occupied)==56 and len(set(n for n,i in occupied))==53)
    return rows


def extract(queue,reg,index,layers=None):
    from pypdf import PdfReader
    path=Path(read(SOURCE/'manifest.json')['sources'][0]['locator'])
    require(digest(path)==queue['source'])
    doc=PdfReader(path)
    require(len(doc.pages)==len(index))
    texts,units={},{}
    for n,row in enumerate(index,1):
        key=f'u.pdf{n:03}'
        u=reg['units'][key]
        item=units[key]=dict(id=key,pdf=n,section=u['owner'],pin=u['pageText'],
            keys=list(u['keys']),figures=list(u['figures']),bindings=[],approval='withheld')
        if u['review']=='reserved.setup':
            item['status']='reserved'
            continue
        raw=doc.pages[n-1].extract_text().replace('\xad\n','').replace('\xad','')
        require(sha256(raw.encode()).hexdigest()==u['pageText'])
        if layers is not None:
            layers[key]=raw
        text=texts[n]=' '.join(raw.split())
        queued=queue['pages'].get(key,{})
        markers={kind:[m.start() for m in re.finditer(pattern,text,re.I)] for kind,pattern in MARKERS.items()}
        item.update(status='review-only',text=text,checks=scan(text),markers=markers,
                    headings=row['headings'],flags=sorted(queued.get('requirements',{})),
                    risks=sorted({risk for risk,present in [
                        ('sparse',len(text)<200),('layout',bool(u['figures'])),
                        ('encoding','\ufffd' in raw),('table',bool(markers['table'])),
                        ('linked',bool(markers['dependency']))] if present}))
    return texts,units


def regions(reg,queue,units):
    groups={k:dict(id=k,units=[],keys=[],figures=[],bindings=[],references=[],blocked=[],
                    requirements={},authority='review-only') for k in reg['sections']}
    issues=Counter()
    # A letter in a reference to an appendix is not an overland key.
    section_ids={v['section'].split(' · ')[0]:v['first'] for v in reg['sections'].values()}
    for k,u in units.items():
        group=groups[u['section']]
        group['units'].append(k)
        if u['status']=='reserved':
            group['blocked'].append(k)
            continue
        group['keys'].extend(u['keys'])
        group['figures'].extend(u['figures'])
        group['bindings'].extend(u['bindings'])
        for f in u['flags']:
            group['requirements'].setdefault(f,[]).append(k)
        for ref in queue['pages'].get(k,{}).get('references',[]):
            lookup=ref.get('key')
            kind=ref['type']
            if kind in ('appendix','chapter'):
                n=section_ids.get(lookup)
            elif kind=='printed-page':
                n=int(lookup)+1
            elif kind=='external':
                n=None
            else:
                require(kind in ('area','area-tag','crypt','heading'))
                n=reg['keys'].get(lookup,{}).get('page')
            require(n==ref.get('pdf'))
            end=f"u.pdf{n:03}" if n else None
            state=('external' if kind=='external' else 'unresolved' if end is None
                   else 'reserved' if units[end]['status']=='reserved' else 'candidate')
            issues[state]+=1
            group['references'].append(dict(unit=k,key=lookup,type=kind,offset=ref.get('offset'),
                basis=ref.get('via'),destination=end if state=='candidate' else None,status=state))
    regions=list(groups.values())
    require(Counter(u for g in regions for u in g['units'])==Counter({k:1 for k in units}))
    require(len({x for g in regions for x in g['bindings']})==164)
    return regions,dict(issues)


def profiles(review,texts,reg,decisions):
    prepared=[]
    subs={r['id']:r for r in decisions}
    for card in review['profiles']:
        cited(card['source'],texts,reg)
        path=WORK/('unit-'+card['id']+'.png')
        src.ensure_private(path)
        require(digest(path)==card['strip'])
        cue=card['source']['cue'].replace('l 0','10').replace('O ft.', '0 ft.').replace('Oft.', '0 ft.')
        for field,tag in [('ac','Armor Class'),('hp','Hit Points'),('speed','Speed')]:
            require(re.search(tag+r' (\d+)',cue) and int(re.search(tag+r' (\d+)',cue)[1])==card[field])
        binding=card['binding']
        prepared.append({**card,'scope':'isolated-trait-only'})
        if binding:
            decision=subs[binding]
            require(decision['pdf']==card['source']['pdf'])
            book=read(src.PRIVATE/binding[0]/'conditions.json')
            gate=next(g for g in book['gates'] if g['id']==binding)
            prepared[-1]['effect']={k:decision[k] for k in ('trigger','check','onPass','onFail')}
            prepared[-1]['effect']['all']=gate['all']
    require(len({c['id'] for c in prepared})==len(prepared)==18)
    return dict(format=1,profiles=prepared,revision=checksum(prepared),authority='isolated-only')


def intro(review, texts, reg):
    area=read(INTRO/'outcome.json')
    prior=read(INTRO/'review.json')
    keys={r['record'].removeprefix('place.'):k for k,r in reg['keys'].items()
          if r.get('record','').startswith('place.')}
    places={x['id']:x for x in review['places']}
    require(set(places)=={x['id'] for x in area['places']} and len(places)==16)
    occupants={x['id']:x['at'] for x in area['people']}
    items={x['id']:x['at'] for x in area['items']}
    events={x['id']:x for x in area['events']}
    facts={x['id'] for x in area['facts']}
    require(all(set(e.get('needs',[]))<=facts and ('fact' not in e or e['fact'] in facts)
                for e in events.values()))
    cases=review['cases']
    require(len({c['id'] for c in cases})==len(cases))
    for c in cases:
        cited(c['source'],texts,reg)
        require(c['place'] in places and c['all'] and len(c['all'])==len(set(c['all'])))
        if c['check']:
            require(src.check_cue(c['check'])==c['source']['cue'])
        if c['id'] in events:
            original=events[c['id']]
            require(c['place']==original['at'] and c['fact']==original['fact'])
            if c['check']:
                require(original['dc']==c['check']['dc'] and original['skill']==c['check']['skill'])
    records=[]
    for k,p in places.items():
        cited(p['source'],texts,reg)
        require(set(p['people'])=={i for i,v in occupants.items() if v==k})
        require(set(p['items'])=={i for i,v in items.items() if v==k})
        require(set(p['events'])=={i for i,e in events.items() if e.get('at',occupants.get(e.get('person')))==k})
        ids=[x['id'] for x in cases if x['place']==k]
        enemy=area.get('encounter',{})
        attach=enemy.get('at')==k
        require(attach==(p['encounter']=='outside-endpoint'))
        coverage=dict(people='bound' if p['people'] else 'conditional' if p['roles'] else 'none-observed',
            encounters=p['encounter'],items='bound' if p['items'] else 'source-only' if p['objects'] else 'none-observed',
            secrets='conditional' if p['secrets'] else 'none-observed')
        records.append({**p,'anchor':k,'mapKey':keys.get(k),'cases':ids,'coverage':coverage,
                        'encounters':[enemy['map']['encounter']['template']] if attach else []})
    routes=[{**{key:r[key] for key in ('id','from','to')},'needs':r.get('needs',[]),
             'binding':prior['links'][r['id']]} for r in area['routes']]
    require(len(routes)==len(prior['links'])==16 and all(r['back'] for r in area['routes']))
    require(all(x['from'] in places and x['to'] in places and set(x['needs'])<=facts for x in routes))
    require(len({tuple(sorted([r['from'],r['to']])) for r in routes})==16)
    result=dict(format=1,areaHash=digest(INTRO/'outcome.json'),entry=area['entry'],
                places=records,routes=routes,cases=cases,events=list(events.values()),
                authority='offline-review-only',unsupported=prior['blocked'],deferred=prior['limits'])
    result['revision']=checksum(result)
    return result


def additional(units, intro):
    ledger=WORK/'decisions.json'
    src.ensure_private(ledger)
    src.ensure_private(WORK/'audit',True)
    require(digest(ledger)==EXTRA)
    records=read(ledger)['entries']
    require(len(records)==101)
    for case in intro['cases']:
        if not case['check']:
            continue
        s=case['source']
        u=units[f"u.pdf{s['pdf']:03}"]
        match=next(c for c in u['checks'] if c['offset']==s['offset'])
        require(match['reviewed'] is None and match['check']==case['check'])
        match['reviewed']='intro-'+case['id']
        u['bindings'].append(match['reviewed'])
    for i,r in enumerate(records):
        require(r['id']==f'x{i:03}')
        u=units[f"u.pdf{r['pdf']:03}"]
        require(u['pin']==r['pin'] and u['status']=='review-only')
        match=next(c for c in u['checks'] if c['offset']==r['offset'])
        require(match['reviewed'] is None and match['cue']==r['cue'])
        spec=match['check']
        if match['canonical']:
            require(spec==r['checks'][0])
        else:
            require(r['checks']==[dict(spec,skill=name) for name in spec['skill'].split(' or ')])
        for test in r['checks']:
            src.check_cue(test)
            if 'skill' in test:
                require(test['skill'] in batches.SKILLS[test['ability']])
        if r['linked']:
            parent=next(x for x in records[:i] if x['id']==r['linked'])
            require(parent['kind']=='group' and parent['pdf']==r['pdf'] and
                    parent['checks']==r['checks'] and parent['all']==r['all'])
        batches.check_gates(dict(id=r['id'],all=r['all']),r['id'])
        picture=WORK/'audit'/(r['id']+'.png')
        src.ensure_private(picture)
        require(digest(picture)==r['strip'])
        match['reviewed']=r['id']
        u['bindings'].append(r['id'])
    require(all(c['reviewed'] for u in units.values() for c in u.get('checks',[])))
    return dict(format=1,authority='rehearsal-only',entries=records,revision=EXTRA)


def prepare():
    import audit_layout
    queue,reg,index,review=sources()
    counts=inventory(reg,index,queue)
    layers={}
    texts,units=extract(queue,reg,index,layers)
    decisions=add_decisions(reg,texts,units)
    cards=profiles(review,texts,reg,decisions)
    area=intro(review,texts,reg)
    rules=additional(units, area)
    sections,links=regions(reg,queue,units)
    stats=Counter()
    for u in units.values():
        if u['status']=='reserved':
            continue
        stats.update({'checks':len(u['checks']),'risks':len(u['risks']),
                      'headings':len(u['headings']),'reviewed':len(u['bindings'])})
        stats.update({k:len(v) for k,v in u['markers'].items()})
    counts.update(stats)
    counts.update(reopened=len(texts),queue=len(queue['pages']),links=links,
        families=sum(x=='missing' for x in queue['rules'].values()),profiles=len(cards['profiles']),
        boundProfiles=sum(bool(r['binding']) for r in cards['profiles']),
        locationChecks=len(area['cases']),locations=len(area['places']),categories=sum(len(p['coverage']) for p in area['places']))
    version=checksum([BASIS,src.BASE,EXTRA,units,sections])
    layout=audit_layout.compare(queue,reg,layers,units,sections,version)
    anchors=dict(format=1,authority='review-only',revision=version,
                 keys=[dict(id=k,unit=f"u.pdf{v['page']:03}",kind=v['kind'],status=v['review'])
                       for k,v in reg['keys'].items()],
                 figures=[dict(id=k,unit=u['id'],kind=reg['illustrations'][k]['type'])
                          for u in units.values() if u['status']!='reserved' for k in u['figures']])
    return dict(intro=area,profiles=cards,rules=rules,anchors=anchors,layout=layout,
                regions=dict(format=1,revision=version,regions=sections),
                citations=dict(format=1,revision=version,units=units),coverage=counts)
