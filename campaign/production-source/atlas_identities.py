"""Canonical identity and reference index for authoring. No identity implies knowledge or travel."""
from collections import defaultdict,Counter
from atlas import g,require,get,L,ATLAS,trusted,pin
from atlas_review3 import stored,REVIEW,FOLDER
from atlas_precision import precision,PRECISION
from atlas_views import AUDIT
from atlas_lexicon import norm

PACKAGE='5927327b3ab95877d76e5e2314aee8b98122ae65c5062f5b4504115f1bacddfd'
REFERENCES='d7c97d6db06055effc10db8fd443d842f03e2f246b7a371081d7f8d3d4399fd8'
MENTIONS='ffed305a9b32eb70c47ad5e557b1c65bcfaa3d85c38771e7ed7fd9364c5d2990'
INVENTORY='8799183df9d5dbfcfcfe3e8f546044fdad08e7494107d20e53dd2cef33689e58'

def key(kind,identity):
    return kind+'-'+pin('identity-v1|'+kind+'|'+identity)

def inputs():
    paths=[g.SOURCE/name for name in ('package.json','references.tsv','pilot/mentions.tsv','inventory.tsv')]
    for path in paths:g.src.ensure_private(path)
    require(all(g.digest(path)==expected for path,expected in zip(paths,[PACKAGE,REFERENCES,MENTIONS,INVENTORY])))
    return (g.read(paths[0])['records'],*[g.table(path) for path in paths[1:]])

def record_index(units,records,links,mentions,inventory):
    by={x['id']:x for x in records}
    register={x['id']:x for x in links}
    require(len(by)==len(records)==len(register)==len(links)==204 and by.keys()==register.keys())
    ids={k:key(v['kind'],k) for k,v in by.items()}
    entities={}
    index=defaultdict(set)
    reverse=defaultdict(list)
    for k,r in by.items():
        rel=register[k]
        require(r['access']=='gm' and len(r['evidence'])>0 and set(r['evidence'])<=units.keys())
        require(all(r[z]==rel[z] for z in ('kind','basis','section')))
        require(sorted(r['evidence'])==sorted(rel['units'].split()))
        require(sorted(r['refs'])==sorted(rel['refers_to'].split()) and len(set(r['refs']))==len(r['refs']))
        outgoing=[]
        for v in r['refs']:
            require(v in ids)
            reverse[v].append(k)
            outgoing.append(ids[v])
        names=[norm(r['data'][f]) for f in ('name','alias') if isinstance(r['data'].get(f),str)]
        e=entities[ids[k]]=dict(kind=r['kind'],source=g.checksum(r),signature=g.checksum(rel),
             citations=[dict(unit=x,pin=units[x]['pin']) for x in r['evidence']],uses=outgoing)
        for alias in names:
            if alias:index[pin(alias)].add(ids[k])
    for k,rel in register.items():
        require(sorted(reverse[k])==sorted(rel['used_by'].split()))
        entities[ids[k]]['usedBy']=[ids[t] for t in sorted(reverse[k])]
    aliases=[]
    annotated=Counter((x['unit'],x['locator'],x['observed'],x['target'] or '-') for x in inventory if x['kind']=='mention')
    for item in mentions:
        tag=item['unit'],item['section']+' · '+item['context'],item['name'],item['candidates']
        require(annotated.pop(tag)==1 and item['unit'] in units)
        candidates=[] if item['candidates']=='-' else [ids[x] for x in item['candidates'].split()]
        require(len(set(candidates))==len(candidates))
        # A name mentioned at one site cannot inherit the best-known actor
        # elsewhere. Bind only the explicit, unique local declaration.
        token=pin(norm(item['name']))
        state='excluded' if not candidates else 'ambiguous' if len(candidates)>1 else 'single'
        if len(candidates)==1:index[token].add(candidates[0])
        aliases.append(dict(record=g.checksum(item),unit=item['unit'],name=token,choices=candidates,state=state))
    require(not annotated)
    places={}
    for item in inventory:
        if item['kind']!='map-key':continue
        k=item['target']
        require(by[k]['kind']=='place' and by[k]['data']['key']==item['observed']
                and by[k]['data']['level']==item['locator'] and item['unit'] in units)
        tag=g.checksum([item['locator'],item['observed']])
        require(tag not in places)
        places[tag]=dict(target=ids[k],unit=item['unit'],source=g.checksum(item))
    return dict(entries=entities,mentions=aliases,names={t:sorted(s) for t,s in index.items()},places=places)

def resolve(group,token,kind,unit,context):
    require(all(type(x) is str and x for x in (token,kind,unit,context)))
    hits=[a for a in group['mentions'] if (a['record'],a['name'],a['unit'])==(context,token,unit)]
    require(len(hits)==1 and hits[0]['state']=='single')
    ident,=hits[0]['choices']
    require(group['entries'][ident]['kind']==kind and ident in group['names'][token])
    return ident

def build():
    units,layout,_=L.inputs()
    registry=stored(); quality=precision()
    source=trusted('atlas',ATLAS);audit=trusted('atlas-audit',AUDIT)
    require(registry['revision']==source['revision']==layout['revision']==audit['revision'])
    overlay={s['id']:s for batch in quality['pages'].values() for s in batch['candidates']}
    anchors={n:dict(unit=e['unit'],kind=e['kind']) for n,e in source['targets'].items()}
    groups={k:i for i,gp in enumerate(registry['groups']) for k in gp['units']}
    records=record_index(units,*inputs())
    require(set(groups)==set(units))
    records['sites']={k:dict(group=groups[k],source=unit['pin']) for k,unit in units.items()}
    typed=[r for section in get('regions')['regions'] for r in section['references']]
    origins={r['id']:r for page in registry['pages'].values() for r in page['links']}
    out=[];reverse=defaultdict(list);held=[]
    for edge,t in zip(source['edges'],typed,strict=True):
        ident=edge['id'];entry=origins.pop(ident)
        unit=edge['unit']
        require(t['unit']==unit and entry['basis']==edge['basis'] and t['offset']==edge['offset'])
        target=edge['target']
        proof=entry
        if edge['reason']=='glyph':
            checked=overlay.pop(ident)
            require(checked['expected']==pin(norm(t['key'])) and checked['source']==entry['proof']['identity'])
            if checked['state']=='corroborated':
                target='location/'+t['key']
                require(anchors[target]['kind']=='location' and anchors[target]['unit']==t['destination'])
                proof=checked
        if target is None:
            require(edge['state']=='withheld')
            held.append(dict(id=ident,unit=unit,reason=edge['reason'],pin=g.checksum(entry)))
            continue
        dest=anchors[target]['unit']
        require(dest in units and dest==t['destination'])
        out.append(dict(id=ident,source=unit,origin=t['basis'],destination=dest,
                        target=key('anchor',target),kind=anchors[target]['kind'],
                        state='optical' if edge['reason']=='glyph' else entry['status'],
                        groups=[groups[unit],groups[dest]],basis=g.checksum(proof)))
        reverse[target].append(ident)
    require(not origins and not overlay)
    nodes={key('anchor',n):dict(q,usedBy=reverse[n]) for n,q in anchors.items()}
    # A reference to the same chapter in the reading log and the actual text
    # remains two distinct pieces of evidence. Never infer a passage.
    dependencies=[]
    for m,r in audit['markers'].items():
        if r['kind']!='dependency':continue
        name=r.get('target')
        if not name:
            dependencies.append(dict(id=m,unit=r['unit'],status='withheld'))
            continue
        a=audit['targets'][name]
        require(m in a['uses'] and a['unit'] in units)
        tag=key('anchor',name)
        node=nodes.setdefault(tag,dict(unit=a['unit'],kind=a['kind'],usedBy=[]))
        require(a['kind']==node['kind'] and a['unit']==node['unit'])
        node.setdefault('markers',[]).append(m)
        dependencies.append(dict(id=m,unit=r['unit'],status='linked',target=tag))
    return dict(format=1,revision=layout['revision'],purpose='index-only',permissions=[],
                inputs=[REVIEW,PRECISION,AUDIT,PACKAGE,REFERENCES,MENTIONS,INVENTORY],
                records=records,anchors=nodes,links=out,held=held,dependencies=dependencies)

IDENTITIES='f8263ab58c424f1e4b10176db86a340faba5a84d6c0ccef4465c4515fa24c971'

def graph():
    g.src.ensure_private(FOLDER,True)
    file=FOLDER/'identities.json'
    g.src.ensure_private(file)
    require(g.digest(file)==IDENTITIES)
    return g.read(file)
