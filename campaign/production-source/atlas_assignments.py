"""Source assignments in a reviewed plan. There is no runtime occupancy in this file."""
from collections import defaultdict
from atlas import g,L,require,trusted,pin
from atlas_identities import inputs,graph,key,resolve,IDENTITIES,FOLDER
from atlas_scope import source_index,SCOPE
from atlas_conditions import checked,CONDITIONS
from atlas_lexicon import norm
import actor_registry as actors
import roster_v2

SITES='6942bf769e38aec26ae8602f52ce4f76e534f26c51e43b02ded700abe0ecc1a8'

def establish():
    source=source_index()
    raw,refs,mentions,inventory=inputs()
    by={m['id']:m for m in raw}
    catalog=graph()['records']
    units,layout,_=L.inputs()
    sites=trusted('actor-sites-v1',SITES)
    conditions=checked()
    require(not sites['permissions'] and sites['authority']=='authoring-only')
    require(layout['revision']==source['revision']==conditions['revision'])
    ids={ident:key(row['kind'],ident) for ident,row in by.items()}
    roster={m['id']:m for m in sites['inventory']}
    declarations={}
    for ref in refs:
        if ref['kind'] not in ('npc','encounter','faction'):continue
        k=ref['id']
        item=roster.pop(actors.key('entry',k))
        require(item['record']==roster_v2.seal(ref) and item['kind']==ref['kind'])
        require(item['pages']==catalog['entries'][ids[k]]['citations'])
        declarations[ids[k]]=dict(kind=item['kind'],register=g.checksum(item),place=None)
    require(not roster)
    # A prefix is a namespace, not a level ID. Uniqueness is required both
    # globally in the approved figure and in the independent keyed directory.
    labels={}
    for tag,x in source['approved'].items():
        if x['kind']!='plan-key':continue
        prefix,local=tag.split('.')
        require(prefix and local and local.casefold() not in labels)
        labels[local.casefold()]=tag
    scheduled={}
    for r in inventory:
        if r['kind']!='map-key':continue
        dest=r['target'];p=by[dest]
        require(p['kind']=='place' and p['data']['level']==r['locator'] and p['data']['key']==r['observed'])
        claim=catalog['places'][g.checksum([r['locator'],r['observed']])]
        require(claim['target']==ids[dest] and claim['source']==g.checksum(r))
        tag=labels.pop(r['observed'].casefold())
        site=source['approved'][tag]
        require(site['unit']==r['unit'] and r['unit'] in p['evidence'] and site['source']==units[r['unit']]['pin'])
        require(ids[dest] not in scheduled)
        scheduled[ids[dest]]=dict(tag=tag,figure=site['figure'],unit=site['unit'],record=site['identity'],
                        identity=claim['source'],level=g.checksum(r['locator']),associations=[])
    require(not labels and len(scheduled)==57)
    holds=[];policies={}
    for name,doc in by.items():
        ident=ids[name]
        at=doc['data'].get('at')
        if not at:
            if doc['kind']=='npc':holds.append(dict(id=ident,reason='no-explicit-place'))
            continue
        kind=doc['kind']
        places=at if type(at) is list else [at]
        require(len(set(places))==len(places) and places)
        for place in places:
            entry=catalog['entries'][ident]
            target=ids[place]
            row=catalog['entries'][target]
            require(row['kind']=='place' and target in entry['uses'] and ident in row['usedBy'])
            shared=sorted(set(doc['evidence'])&set(by[place]['evidence']))
            require(shared and all(k in units for k in shared))
            if target not in scheduled:
                holds.append(dict(id=ident,reason='no-figure-join'))
                continue
            require(all(c!=scheduled[target]['unit'] for c in shared))
            keyid=g.checksum([ident,target,entry['source'],row['source']])
            require(keyid not in policies)
            deps=[]
            if kind=='encounter':
                for n in doc['data']['participants']:
                    require(n in doc['refs'] and by[n]['kind']=='npc' and by[n]['data']['at']==place)
                    deps.append(ids[n])
            if kind in ('npc','encounter'):
                require(declarations[ident]['place'] is None)
                declarations[ident]['place']=target
            policies[keyid]=dict(id=ident,kind=kind,place=target,shared=shared,participants=deps,
                        source=entry['source'],trigger='unresolved',coordinates=None)
            scheduled[target]['associations'].append(keyid)
    # A whole mention must belong to one locally declared name and one
    # visually supported interval. This establishes a citation only.
    notes=defaultdict(list)
    for n in catalog['mentions']:notes[n['unit'],n['name']].append(n)
    contexts=defaultdict(list)
    for context,x in conditions['contexts'].items():contexts[x['unit']].append((context,x))
    references={}
    for group,batch in sites['groups'].items():
        for page in batch:
            k=page['unit'];text=units[k]['text']
            require(units[k]['section']==group and units[k]['pin']==page['pin'])
            for s in page['sites']:
                start,end=s['evidence']['start'],s['evidence']['end']
                token=pin(norm(text[start:end]))
                local=notes.get((k,token),[])
                mention=None
                if len(local)==1 and local[0]['state']=='single' and s['visual']['status']=='supported':
                    target,=local[0]['choices']
                    if target in declarations:
                        require(resolve(catalog,token,declarations[target]['kind'],k,local[0]['record'])==target)
                        mention=target
                matches=[]
                for cid,c in contexts[k]:
                    if c['start']<=start and end<=c['end']:
                        for m in c['markers']:
                            if m in conditions['rows']:
                                condition=conditions['rows'][m]
                                role='context'
                                for side in ('cause','effect'):
                                    part=condition[side]
                                    if part['start']<=start and end<=part['end']:role=side
                                matches.append([cid,m,role])
                if not matches and not local:continue
                name=s['id']
                require(name not in references)
                references[name]=dict(unit=k,source=g.checksum(s),declaration=mention,
                    conditions=matches,local=len(local),supported=s['visual']['status']=='supported')
    return dict(format='andnd.source-assignments.1',revision=layout['revision'],authority='citation-only',
                permissions=[],inputs=[IDENTITIES,SCOPE,SITES,CONDITIONS],places=scheduled,
                associations=policies,declarations=declarations,references=references,holds=holds)

ASSIGNMENTS='0ffcafa3688def7686212c839457a83e3fe8fafaf8b3857acca1376c012652e6'

class Index:
    """One-way internal lookup. A source association cannot be used for entry or disclosure."""
    def __init__(self,revision):
        path=FOLDER/'assignments.json'
        g.src.ensure_private(FOLDER,True)
        g.src.ensure_private(path)
        require(g.digest(path)==ASSIGNMENTS)
        self._index=g.read(path)
        require(self._index['revision']==revision)

    def project(self,role,figure,tag):
        require(role in ('map-citation','cast-citation') and type(figure) is str and type(tag) is str)
        places=[(k,p) for k,p in self._index['places'].items() if p['tag']==tag and p['figure']==figure]
        require(len(places)==1)
        name,place=places[0]
        packet=dict(source=ASSIGNMENTS,revision=self._index['revision'],role=role,tag=tag,figure=figure,
                    place=name,level=place['level'],identity=place['identity'],permissions=[],authority='citation-only')
        if role=='cast-citation':
            records=[]
            for k in place['associations']:
                r=self._index['associations'][k]
                if r['kind'] not in ('npc','encounter'):continue
                require(self._index['declarations'][r['id']]['place']==name)
                records.append(dict(identity=r['id'],kind=r['kind'],citation=k))
            packet['records']=records
        return packet

    def accept(self,role,figure,tag,view):
        require(g.encode(self.project(role,figure,tag))==g.encode(view))
        return True
