"""Compile the licensed authoring index. Nothing here grants play or disclosure."""
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
import os
import re
from tempfile import NamedTemporaryFile

import guide as g
import locators as L
from guide import require

PINS = dict(L.PINS, regions='b97bf59979f2e373f66004b433426fe07c3db26eb4e44eaef6fc83b748777cd4',
            locators='97804b94061b8e55fc68ae1263ec2f2b7cb7c3911649f19f312a7a560f2662e2',
            anchors='18fd8aac574744b24715898a938b52817d7011ff668c4962138a535679c73f66',
            rules='71ba1e762d55ecd40a25ec654d1908490b188058d059d48e05e04de9a88282ce',
            intro='cc970d6a390f63f42f2b57f3b9b2d88df22a30f65011c7c126931c80877a2d5b',
            profiles='8958fa24191fb997b162774525c59ea1f432b41c004060a6e503077efd5cd804',
            roster='8cf3e9b1467573b79bb6c07f2ea2939b2d637845db75c9f84345d2609a84bced')
READING = '59adf704e98a0388c2298a6120e419ccb3030e5ac92c2c7646c738bee15bbbcd'
def pin(s):
    return sha256(s.encode()).hexdigest()

def get(name):
    file = g.WORK/(name+'.json')
    g.src.ensure_private(file)
    require(g.digest(file)==PINS[name])
    return g.read(file)

def publish(name, data):
    require(name in ('atlas','atlas-images','atlas-tables','atlas-claims','atlas-audit','atlas-clauses','atlas-positions','atlas-effects'))
    g.src.ensure_private(g.WORK,True)
    dest=g.WORK/(name+'.json')
    if not dest.exists():
        with NamedTemporaryFile(dir=g.WORK, delete=False) as f:
            try:
                f.write(g.encode(data))
                f.flush()
                os.fsync(f.fileno())
                os.link(f.name,dest)
            finally:
                Path(f.name).unlink(missing_ok=True)
    g.src.ensure_private(dest)
    require(dest.read_bytes()==g.encode(data))

def originals():
    import pypdf
    units,layout,path=L.inputs()
    notes=g.SOURCE/'reading/pages.tsv'
    require(g.digest(notes)==READING)
    readings={r['unit']:r for r in g.table(notes) if r['unit'] in units}
    require(set(readings)==set(units))
    doc=pypdf.PdfReader(path)
    layers={}
    for key,u in units.items():
        s=doc.pages[u['pdf']-1].extract_text().replace('\xad\n','').replace('\xad','')
        require(pin(s)==u['pin'] and ' '.join(s.split())==u['text'])
        layers[key]=dict(layer=s,reading=readings[key]['observation'],review=readings[key]['review_note'])
    return units,layout,layers

def token(s, key, kind):
    """Replay only exact locators. Confused map glyphs are a separate review class."""
    term=re.escape(key)
    if kind=='external':
        term=r"\s+".join(re.escape(w).replace('’',"[’']").replace("\\'", "[’']") for w in key.split())
    elif kind=='heading':
        term=r'\s*'.join(map(re.escape,key))
    elif kind=='crypt':
        term=r'crypt\s*'+re.escape(key.rsplit('.',1)[1])
    elif kind=='area-tag':
        term=r'areas?\s*'+r'\s*'.join({'0':'[0o]','1':'[1li]'}.get(w,re.escape(w)) for w in key)
    else:
        noun={'chapter':'chapter','printed-page':r'(?:page|p\.)','appendix':'appendix','area':'area'}[kind]
        term=noun+r'\s*'+term
    hit=re.match(term+r'(?![a-z0-9])',s,re.I|re.ASCII)
    return hit.end() if hit else 0

def graph(units,layout,layers,register):
    groups=get('regions')['regions']
    keys={a['id']:a for a in get('anchors')['keys'] if a['unit'] in units}
    refs=[r for group in groups for r in group['references']]
    typed={'area-tag':'location','area':'overland','crypt':'crypt','heading':'location'}
    entries={}; inbound=defaultdict(list)
    def add(target,k,kind):
        require(k in units)
        body=dict(unit=k,kind=kind)
        require(entries.setdefault(target,body)==body)
        return target
    for k in units:
        add('page/'+k,k,'page')
    for key,x in keys.items():
        require(key in units[x['unit']]['keys'])
        add(x['kind']+'/'+key,x['unit'],x['kind'])
    sections={v['section'].split(' · ')[0]:v['first'] for v in register['sections'].values()}
    edges=[]
    for n,(ref,proof) in enumerate(zip(refs,layout['links'],strict=True)):
        k=ref['unit']; key=ref['key']; kind=ref['type']; start=ref['offset']
        layer=layers[k][ref['basis']]
        require(proof['unit']==k and proof['offset']==start and proof['digest']==pin(layer)
                and proof['basis']==ref['basis'] and proof['destination']==ref['destination'])
        size=token(layer[start:],key,kind)
        target=None
        destination=ref['destination']
        state='withheld'; reason=ref['status']
        if reason=='candidate':
            require(destination in units)
            if kind in typed:
                obj=keys[key]
                require(obj['kind']==typed[kind] and obj['unit']==destination)
                target=typed[kind]+'/'+key
            elif kind in ('chapter','appendix'):
                require(sections[key]==units[destination]['pdf'])
                target=add(kind+'/'+key,destination,kind)
            else:
                require(kind=='printed-page' and int(key)+1==units[destination]['pdf'])
                target='page/'+destination
            if not size:
                reason='locator'
            elif kind=='area-tag' and not re.fullmatch(r'areas?\s*'+re.escape(key),layer[start:start+size],re.I):
                reason='glyph'
            else:
                state='linked'; reason=None
        if state=='withheld':
            target=destination=None
        edge=dict(id=f'r{n:04d}',unit=k,offset=start,end=start+size,basis=ref['basis'],
                  source=proof['digest'],type=kind,token=pin(layer[start:start+size]) if size else None,
                  state=state,reason=reason,destination=destination,target=target)
        edges.append(edge)
        if target:
            inbound[target].append(edge['id'])
    for key,body in entries.items():
        body['uses']=inbound[key]
    return entries,edges

def claims(units):
    # Load each family through its own frozen inspector, preserving separate
    # evidence and intent. Do not guess who witnessed a bare pass flag.
    source={}
    def add(k,source_row,scope,tests,requires,passed=None,failed=None,**options):
        require(k not in source)
        source[k]=dict(scope=scope,checks=tests,requires=requires,passBranch=passed,
                       failBranch=failed,record=g.checksum(source_row),options=options)
    for r in g.src.review()['rows']:
        add(r['id'],r,'threshold',[r['check']],[dict(subject='scene',key=r['trigger'],is_required=True)])
    for part in g.PARTS:
        data=g.read(g.src.PRIVATE/part/'review.json')['rows']
        gates={x['id']:x['all'] for x in (data if part=='variants' else
                                         g.read(g.src.PRIVATE/part/'conditions.json')['gates'])}
        for r in data:
            add(r['id'],[r,gates[r['id']]],'audience',[r['check']],gates[r['id']],r['onPass'],r['onFail'],
                trigger=r['trigger'],modifier=r.get('modifier'))
    for r in get('intro')['cases']:
        if r['check']:
            add('intro-'+r['id'],r,'discovery',[r['check']],
                [dict(subject='scene',key=t,is_required=True) for t in r['all']],r['fact'],place=r['place'])
    for r in get('rules')['entries']:
        add(r['id'],r,'group-member' if r['linked'] else 'flag',r['checks'],r['all'],
            r['passFlag'],r['failFlag'],**{f:r[f] for f in ('kind','linked','margin','advantage','variantGate')})
    locations={(p['unit'],s['offset']):s for p in get('locators')['pages']
               for s in p['spots'] if s['kind']=='check'}
    rows=[]
    for k,u in units.items():
        for match in u['checks']:
            ident=match['reviewed']; i=match['offset']; s=locations.pop((k,i))
            entry=source.pop(ident)
            require(s['status']=='located' and u['text'][i:s['end']]==match['cue'] and entry['requires'])
            tests=entry['checks']
            require(tests[0]['dc']==match['check']['dc'])
            if entry['options'].get('variantGate'):
                require(len(tests)==2)
                alternatives=list(re.finditer(r'(?<!\d)'+str(tests[1]['dc'])+r'(?!\d)',
                                              u['text'][s['end']:i+120]))
                require(len(alternatives)==1)
                m=alternatives[0]
                entry['options']['alternateSpan']=[s['end']+m.start(),s['end']+m.end()]
            else:
                require(all(test['dc']==match['check']['dc'] for test in tests))
            for term in entry['requires']:
                if 'is_required' in term:
                    term['is']=term.pop('is_required')
                require(sorted(term)==['is','key','subject'] and type(term['is']) is bool)
            rows.append(dict(id=ident,unit=k,offset=i,end=s['end'],evidence=g.checksum(s),
                             state='bounded',**entry))
    require(not locations and not source and len(rows)==164)
    return rows

def prepare():
    queue,reg,_,_=g.sources()
    units,layout,layers=originals()
    require(queue['source']==layout['source'])
    targets,edges=graph(units,layout,layers,reg)
    rules=claims(units)
    return dict(format=1,authority='authoring-only',revision=layout['revision'],pins=PINS.copy(),
                targets=targets,edges=edges,rules=rules)

ATLAS='2be6146d6e49b88d3716c9034bb6bd3f4fe2e8456a53b06fad27fa84f334868b'
IMAGES='2139c2250b8216f3117ff816c70bbe346d92752ef055e4c59f565426f3eed598'
ROLES=('source','map','encounter','story','rule')

def trusted(name,expected):
    path=g.WORK/(name+'.json')
    g.src.ensure_private(g.WORK,True)
    g.src.ensure_private(path)
    raw=path.read_bytes()
    require(sha256(raw).hexdigest()==expected)
    import json
    return json.loads(raw,object_pairs_hook=g.src.unique)

def project(role):
    """Private authoring views only. Caller selects a role, never a path or a trust root."""
    require(role in ROLES)
    atlas=trusted('atlas',ATLAS)
    media=trusted('atlas-images',IMAGES)
    require(media['revision']==atlas['revision'])
    obj=dict(format=1,role=role,authority='authoring-only',revision=atlas['revision'],parent=ATLAS,
             permissions=[],references={},checks={},issues=[])
    entries=atlas['targets']
    take={'source':set(typed['kind'] for typed in entries.values()),
          'map':{'location','plan-key','crypt','overland'},'story':{'chapter','appendix','page'},
          'encounter':set(),'rule':set()}[role]
    if role in ('source','map','story'):
        obj['references']={e['id']:{f:e[f] for f in ('unit','type','basis','offset','end','target','token')}
                           for e in atlas['edges'] if e['state']=='linked' and entries[e['target']]['kind'] in take}
        obj['targets']={k:x for k,x in entries.items() if x['kind'] in take}
        obj['issues']=[dict(reference=e['id'],owner='source',reason=e['reason']) for e in atlas['edges']
                       if e['state']!='linked' and (role=='source' or
                           (role=='map')==(e['type'] in ('heading','area','area-tag','crypt')))]
    if role=='source':
        obj['images']=[dict(unit=x['unit'],method=x['review'],evidence=g.checksum(x))
                       for x in media['records']]
    if role in ('source','encounter','story','rule'):
        for r in atlas['rules']:
            summary={key:r[key] for key in ('unit','offset','end','scope','state','evidence','record')}
            if role in ('source','rule','encounter'):
                summary.update(checks=r['checks'],requires=r['requires'],options=r['options'])
            if role in ('source','story'):
                summary.update(success=r['passBranch'],failure=r['failBranch'])
            obj['checks'][r['id']]=summary
    if role=='encounter':
        obj['profiles']={r['id']:dict(unit=f"u.pdf{r['source']['pdf']:03}",profile=g.checksum(r),use='profile-review')
                          for r in get('profiles')['profiles']}
    return g.encode(obj)

def accept(role,raw):
    """Fresh workspace import. Do not deserialize a supplied file until it matches."""
    import json
    require(type(raw) is bytes and 0<len(raw)<=1500000 and raw==project(role))
    return json.loads(raw,object_pairs_hook=g.src.unique)
