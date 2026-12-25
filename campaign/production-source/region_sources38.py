"""Reciprocal source citations against the World planning inventory. No movement graph."""
from collections import Counter
import atlas_bundle as B
import connection_join35 as J
import seam_review as S
import optical_review37 as O
from atlas import g,require,trusted
from atlas_rulebook import bound
from hashlib import sha256
import json
NAME='region-sources38'
ROLLUP='67e86acfde22f492fcbc8d8f48f7a8b1b73895aa9f264dee552c02c9f5b58942'
INPUTS=[ROLLUP,S.HANDOFF,B.SCOPE,B.IDENTITIES,B.BUNDLE,J.DIGEST,J.L.DIGEST,J.I.DIGEST,O.BALANCE]

def world():return S.pinned(S.ROOT/'rollup38.json',ROLLUP)
def pin(obj):
    return sha256(json.dumps(obj,sort_keys=True,separators=(',',':'),allow_nan=False).encode()).hexdigest()

def build():
    doc=world();h=S.pinned(S.ROOT/'handoff.json',S.HANDOFF)
    source=B.source_index();graph=B.graph();links=J.L.verified();study=J.verified()
    base=B.verified();revision=base['revision'];bal=O.balance(revision)
    require(all(x['revision']==revision and not x['permissions'] for x in [h,source,graph,links,study]))
    require(doc['sourceRevision']==revision and not doc['approved'] and not doc['permissions'])
    require(doc['inputs']['scope']==B.SCOPE and doc['inputs']['handoff']==S.HANDOFF)
    groups={k:int(name)for name,b in base['groups'].items()for k in b['units']}
    records={v['id']:v for b in base['groups'].values()for v in b['records']}
    controls={};identities={};receipts={};unmapped={};regions={}
    def entry(kind,u,label):
        key=g.checksum([kind,u,label]);r=records[key]
        require((r['kind'],r['unit'])==(kind,u))
        return key
    def pair(kind,origin,src,target,left,right=None):
        key=g.checksum([kind,origin])
        node=graph['anchors'][target];dst=node['unit']
        require(key not in receipts and src==records[left]['unit'])
        if right:require(dst==records[right]['unit'] and records[left]['source']==records[right]['source'])
        record=dict(kind=kind,source=groups[src],destination=groups[dst],outbound=left,inbound=right,
            target=target,evidence=g.checksum([records[left],records.get(right),node]),permissions=[])
        receipts[key]=record
        if target in identities:identities[target]['incoming'].append(key)
        else:require(node['kind'] in ('chapter','page','appendix'))
    tags=source['approved']|source['holds']
    for name,region in doc['regions'].items():
        require(not region['permissions'] and not region['directedSeams'])
        regions[name]=dict(body=pin(region),identities=sorted(region['identities']),permissions=[])
        for ident,r in region['identities'].items():
            owner=h['owners'][ident];tag=owner['key'];ref=tags[tag];k=ref['unit']
            require(tag in h['aliases'] and h['aliases'][tag]==ident==ref['identity'] and ident not in identities)
            node=graph['anchors'][ident];require((node['unit'],node['kind'])==(k,ref['kind']))
            require(r['reader']==pin(owner) and owner['region']==name and owner['frames']==r['frames'])
            require(all(v in region['frames'] for v in r['frames']))
            token=entry('figure',k,tag)
            require(records[token]['source']==g.checksum(ref))
            issue=bal['groups'][str(groups[k])]['issues'].get(token)
            state=r['state']
            if state=='initial':require(issue is None and tag in source['approved'])
            else:
                require(tag in source['holds'] and issue and issue['state']=='withheld')
                require(bool(issue['earlier'])==(state in ('supplement','title')))
            identities[ident]=dict(region=name,group=groups[k],figure=token,frames=r['frames'],status=state,
                proof=g.checksum([owner,r,node,issue]),incoming=[],permissions=[])
    require(identities.keys()==h['owners'].keys() and len(identities)==len(tags))
    for row in graph['links']:
        label=g.checksum([row['id'],row['basis']])
        u=row['source'];dest=row['destination'];target=row['target']
        left=entry('outbound',u,label);right=entry('inbound',dest,label)
        require(row['groups']==[groups[u],groups[dest]] and records[left]['source']==g.checksum(row))
        require(graph['anchors'][target]['usedBy'].count(row['id'])==1)
        pair('reference',row['id'],u,target,left,right)
    for row in graph['held']:
        left=entry('outbound',row['unit'],row['id'])
        require(records[left]['state']=='withheld' and records[left]['source']==g.checksum(row))
        unmapped[left]=dict(proof=g.checksum(row),owner=groups[row['unit']],reason=row['reason'],permissions=[])
    added=set()
    for row in graph['dependencies']:
        i=row['id'];u=row['unit'];token=entry('cue-dependency',u,i)
        if row['status']=='linked':
            require(i in graph['anchors'][row['target']]['markers'] and records[token]['state']=='comparison')
            pair('dependency',i,u,row['target'],token)
        else:
            require(records[token]['state']=='withheld')
            reference=links['dependencies'].get(i,{}).get('citation')
            if reference:
                citation=links['references'][reference];target=citation['identity']
                require(citation['heading'] and citation['unit']==u and groups[u]==links['group'])
                require(graph['anchors'][target]['kind']=='plan-key' and not citation['permissions'])
                pair('local-heading',i,u,target,token);added.add(i)
            else:unmapped[token]=dict(proof=g.checksum(row),owner=groups[u],reason='no-destination',permissions=[])
    require(len(added)==6)
    for ident,r in identities.items():
        r['incoming'].sort()
        node=graph['anchors'][ident]
        require({i for i in r['incoming']if receipts[i]['kind']!='local-heading'}==
                {g.checksum(['reference',i])for i in node['usedBy']}|{g.checksum(['dependency',i])for i in node.get('markers',[])})
    for key,row in study['excluded'].items():
        require(not row['permissions'] and study['excluded'][row['opposite']]['opposite']==key)
        controls[key]=dict(block=row['reason'],opposite=row['opposite'],basis=g.checksum(row),permissions=[])
    require(len(receipts)==1687 and len(unmapped)==102 and len(controls)==112)
    return dict(format='source-regions.1',revision=revision,inputs=INPUTS,regions=regions,identities=identities,
                references=receipts,open=unmapped,excluded=controls,approved=[],permissions=[],authority='source-only')

DIGEST='7205c2e3f42535dc3c41fcde3e516b8250f600a4dac151aaa87ddbe479e5f962'
def verified():
    d=bound(NAME,DIGEST)
    require(d['inputs']==INPUTS and d['authority']=='source-only' and not d['approved'] and not d['permissions'])
    return d

class Register:
    def __init__(self,revision):
        self._data=verified();self._map=world()
        require(self._data['revision']==revision==self._map['sourceRevision'])
    def bind(self,role,region,packet):
        require(role=='map-citations' and type(region)is str and region in self._data['regions'])
        expected=dict(format=self._map['format'],revision=ROLLUP,region=region,body=self._map['regions'][region],
                      authority='authoring-only',permissions=[],approved=False)
        require(type(packet)is dict and g.encode(packet)==g.encode(expected))
        require(self._data['regions'][region]['body']==pin(packet['body']))
        return References(self._data,region)

class References:
    def __init__(self,d,region):self._d=d;self._region=region
    def inspect(self,identity):
        require(type(identity)is str and identity in self._d['regions'][self._region]['identities'])
        row=self._d['identities'][identity]
        require(row['status']!='held' and row['region']==self._region and len(row['frames'])==1)
        items=[self._d['references'][k]for k in row['incoming']]
        # Consumers get aggregate counts and an opaque signature. They cannot
        # enumerate a different region's sources or use the citation as a route.
        return dict(proof=g.checksum([DIGEST,self._region,identity,row,items]),references=len(items),
                    otherGroups=sum(v['source']!=v['destination'] for v in items),
                    permissions=[],movement=None,arrival=None,eligibility=None,reader=None)
