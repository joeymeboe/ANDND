"""Private revision 2. Only return corrected, role-specific inspection views."""
from collections import defaultdict
import json
import atlas
from atlas import g, require, trusted, get
from atlas_positions import CLAIMS, CLAUSES
from atlas_claims import TABLES, REGISTER, dependencies

POSITIONS='7faaeb8474ce229928bc9eca2c1b5bc74932dcf97e599bb66f3e2cb01488af4b'
VISUAL='3cd0c39cd12f6fa2bbdb31325be0d2126d88407b2fb0ee337639527aa2f8ceb5'
AUDIT='b16fab2759ff062d3155976fcac6f93a775e839e769bd1523c4b51bf89a81e79'

def catalog():
    """Reconcile each locator and route every hold without changing earlier receipts."""
    units,layout,_=atlas.L.inputs()
    packets={name:trusted(name,digest) for name,digest in (
        ('atlas',atlas.ATLAS),('atlas-claims',CLAIMS),('atlas-tables',TABLES),
        ('atlas-clauses',CLAUSES),('atlas-positions',POSITIONS),('visual-review',VISUAL))}
    require(all(r['revision']==layout['revision'] for r in packets.values()))
    visual=packets['visual-review']
    claims=packets['atlas-claims']
    clauses=packets['atlas-clauses']
    source=packets['atlas']
    geometry=packets['atlas-positions']
    pages=geometry['pages']
    offsets={}
    for k,u in pages.items():
        require(u['pin']==units[k]['pin'])
        for i,span in enumerate(u['spans']):
            key=k,span['kind'],span['offset']
            require(key not in offsets and span['state']=='located')
            offsets[key]=i
    def locate(k,kind,n):
        return offsets.pop((k,kind,n))
    issues=[]
    def hold(k,party,reason,identity):
        require(k in units and party in atlas.ROLES)
        issues.append(dict(unit=k,owner=party,reason=reason,reference=identity))
    for u in visual['images']:
        require(not u['transcribed'] and not u['approved'])
        hold(u['unit'],'map' if u['registration'] else 'source',u['review'],g.checksum(u))
    for u in visual['glyphs']:
        require(not u['approval'] and u['state']=='withheld')
        hold(u['unit'],'source','glyph-review',g.checksum(u))
    for edge in source['edges']:
        if edge['state']=='withheld':
            require(edge['target'] is None and edge['destination'] is None)
            hold(edge['unit'],'source',edge['reason'],edge['id'])
    citations={r['id']:locate(r['unit'],'check',r['offset']) for r in source['rules']}
    require(g.digest(g.STAGE/'register.json')==REGISTER)
    sections={r['section'].split(' · ')[0]:r['first'] for r in g.read(g.STAGE/'register.json')['sections'].values()}
    keys=defaultdict(list)
    for a in get('anchors')['keys']:
        if a['unit'] in units:keys[a['id'].upper()].append(a)
    targets={k:dict(kind=v['kind'],unit=v['unit']) for k,v in source['targets'].items()}
    recovered={(r['unit'],r['offset'],r['end']) for r in visual['markers'] if r['state']=='located'}
    markers={};refs=defaultdict(list)
    for entry in claims['markers']:
        k=entry['unit']; ident=entry['id']; kind=entry['kind']
        row=dict(unit=k,kind=kind,position=locate(k,kind,entry['offset']),span=entry['span'],pin=entry['sentence'])
        if not entry['location']:
            recovered.remove((k,entry['offset'],entry['end']))
        if kind=='dependency':
            target,reason=dependencies(entry,units[k],sections,keys,units,targets)
            if entry['location']:require((target,reason)==(entry['target'],entry['reason']))
            if target:
                require(not reason and targets[target]['unit'] in units)
                refs[target].append(ident)
                row['target']=target
            else:hold(k,'source',reason,ident)
        else:
            row['checks']=entry['related']
            row['mode']=entry['mode']
            if kind!='condition':
                hold(k,'rule' if kind=='table' else 'story','interpret-'+kind,ident)
        markers[ident]=row
    require(not recovered)
    for r in clauses['branches']:
        m=markers[r['marker']]
        require(m['kind']=='condition' and m['unit']==r['unit'])
        m['compare']={field:locate(r['unit'],field,r[field]['span'][0]) for field in ('when','consequence')}
        m['operator']=r['operator']
    for r in clauses['exceptions']:
        m=markers[r['marker']]
        require(m['kind']=='condition' and 'compare' not in m)
        hold(m['unit'],'story',r['reason'],r['marker'])
    for r in clauses['terminals']:
        require(r['permission']=='withheld')
        hold(r['unit'],'story','outcome-scope',r['hash'])
    extras={}
    for r in claims['extras']:
        if r['options']:
            extras[r['id']]=dict(unit=r['unit'],position=locate(r['unit'],'additional',r['offset']),
                                 options=r['options'],scope='check-only')
        else:hold(r['unit'],'rule','unknown-threshold',r['id'])
    ranges=[]
    for page in packets['atlas-tables']['sections']:
        k=page['unit']
        for t in page['dice']:
            if t['state']=='intervals':
                ranges.append(dict(unit=k,faces=t['faces'],positions=[
                    locate(k,'range',j['locator']) for j in t['rows']],evidence=g.checksum(t)))
            else:hold(k,'rule','unverified-table',g.checksum(t))
    require(not offsets)
    return dict(format=2,authority='authoring-only',permissions=[],revision=layout['revision'],
                parents={key:g.checksum(value) for key,value in packets.items()},
                citations=citations,issues=issues,markers=markers,extras=extras,ranges=ranges,
                targets={k:dict(**targets[k],uses=v) for k,v in refs.items()},outcomes=clauses['terminals'])

def project(role):
    require(type(role) is str and role in atlas.ROLES)
    base=atlas.project(role)
    record=trusted('atlas-audit',AUDIT)
    geo=trusted('atlas-positions',POSITIONS)
    require(record['revision']==geo['revision']==json.loads(base)['revision'])
    # Stable local indices refer to one page only. Export no unrelated rectangles.
    seen=defaultdict(set)
    out=dict(format=2,role=role,authority='authoring-only',revision=record['revision'],
             permissions=[],base=g.sha256(base).hexdigest(),geometry=POSITIONS,images=geo['images'],
             issues=[r for r in record['issues'] if role=='source' or r['owner']==role])
    if role!='map':
        out['checks']=record['citations']
        checks=json.loads(base)['checks']
        for name,i in out['checks'].items():seen[checks[name]['unit']].add(i)
    if role in ('source','story','map','rule'):
        def enabled(m):
            if role=='source':return True
            if m['kind']=='dependency':
                if role=='rule' or 'target' not in m:return False
                entry=record['targets'][m['target']]
                return (role=='map')==(entry['kind'] in ('location','overland'))
            return (role=='rule' and m['kind']=='table') or (role=='story' and m['kind']!='table')
        markers={k:m for k,m in record['markers'].items() if enabled(m)}
        out['markers']=markers
        out['targets']={m['target']:record['targets'][m['target']] for m in markers.values() if 'target' in m}
        for m in markers.values():
            seen[m['unit']].add(m['position'])
            seen[m['unit']].update(m.get('compare',{}).values())
    if role in ('source','rule','encounter'):
        out['extras']=record['extras']
        for x in out['extras'].values():seen[x['unit']].add(x['position'])
    if role in ('source','rule'):
        out['ranges']=record['ranges']
        for x in out['ranges']:seen[x['unit']].update(x['positions'])
    if role in ('source','story'):
        out['outcomes']=record['outcomes']
    if role=='source':require(set(seen)==set(geo['pages']))
    out['coordinates']={k:{str(i):geo['pages'][k]['spans'][i] for i in ids} for k,ids in seen.items()}
    return g.encode(out)

def accept(role,raw):
    require(type(raw) is bytes and 0<len(raw)<=4000000 and raw==project(role))
    return json.loads(raw,object_pairs_hook=g.src.unique)
