"""Append item 19's corroborated tags to the original regional review.

The base index and every original pin stay immutable. The supplement is for
a local editor. It grants neither a passage nor audience access.
"""
from collections import defaultdict
from hashlib import sha256
import json
import re

from atlas import g, pin, trusted, ATLAS
from atlas_identities import IDENTITIES, key, graph
from atlas_lexicon import norm
from atlas_precision import precision, PRECISION
from atlas_review3 import stored, REVIEW
from connection_graph import BASE, load, private, require, seal, encode, context, sources

BASE_INDEX='4fbcd09816e3078add87eebb5a733fb8d7bb3f7ebfddafb494022f8cb28fd8b7'
PARENTS=(BASE_INDEX,IDENTITIES,PRECISION,REVIEW,ATLAS)


def compile_supplement():
    ids=graph()
    control=precision()
    pages=stored()
    edition=ids['revision']
    require(edition==pages['revision'] and not pages['permissions'])
    require(ids['purpose']=='index-only' and control['authority']=='citation-only' and
            ids['permissions']==control['permissions']==[] and control['input']==REVIEW)
    previous=load(BASE_INDEX,edition)._data
    units,owners,_=context(sources())
    atlas=trusted('atlas',ATLAS)
    require(atlas['revision']==edition and set(units)==set(pages['pages']))
    reverse={key('anchor',target):target for target in previous['targets']}
    require(len(reverse)==len(previous['targets']) and reverse.keys()==ids['anchors'].keys())
    labels={}
    for name,site in ids['records']['sites'].items():
        require(site['source']==units[name]['pin'])
        require(labels.setdefault(site['group'],owners[name])==owners[name])
    require(len(labels)==len(set(labels.values()))==len(set(owners.values())))
    # Keep every cited source group for each explicit record. A common group
    # neither establishes co-presence nor merges two records with similar names.
    catalog=ids['records']['entries']
    obligations={}
    for ident,row in catalog.items():
        all_sites=defaultdict(list)
        for site in row['citations']:
            unit=site['unit']
            require(units[unit]['pin']==site['pin'])
            all_sites[owners[unit]].append(unit)
        for target in row['uses']:
            require(ident in catalog[target]['usedBy'])
        if len(all_sites)>1:
            obligations[ident]=dict(proof=seal(row),sites=dict(all_sites))
    held={(r['channel'],r['id']):r for r in previous['held']}
    links={r['id']:r for r in ids['links']}
    missing={r['id']:r for r in ids['held']}
    require(not links.keys()&missing.keys())
    incoming=defaultdict(list)
    outgoing=defaultdict(list)
    supplemental={}
    unlocated=[]
    for edge in atlas['edges']:
        name,unit=edge['id'],edge['unit']
        if name in missing:
            refusal=missing.pop(name)
            require(refusal['unit']==unit and refusal['reason']==edge['reason'])
            require(held['original',name]['proof']==seal(edge))
            continue
        row=links.pop(name)
        target=reverse[row['target']]
        endpoint=previous['targets'][target]
        dest=endpoint['unit']
        anchor=ids['anchors'][row['target']]
        require(anchor['unit']==row['destination']==dest and anchor['kind']==row['kind'])
        require(row['source']==unit and name in anchor['usedBy'])
        require([labels[n] for n in row['groups']]==[owners[unit],owners[dest]])
        if row['state']!='optical':
            old=previous['original'][name]
            require(old['target']==target and old['proof']==seal(edge))
            if row['state']=='hold':
                unlocated.append(name)
            continue
        require(edge['reason']=='glyph' and edge['state']=='withheld' and edge['target'] is None)
        require(held.pop(('original',name))['proof']==seal(edge))
        site=previous['anchors'][target]
        require(site['unit']==dest and site['scope']==endpoint['scope'])
        proof,=[x for x in control['pages'][unit]['candidates'] if x['id']==name]
        claim,=[x for x in pages['pages'][unit]['links'] if x['id']==name]
        require(claim['status']=='located' and claim['proof']['identity']==proof['source'])
        require(proof['state']=='corroborated' and g.checksum(proof)==row['basis'])
        require(proof['expected']==pin(norm(target.split('/',1)[1])))
        for view in ('local','whole'):
            witness,=proof[view]
            require(pin(witness[1])==proof['expected'] and witness[2]>=60)
        start,end=claim['proof']['span']
        # This pinned pass adds only independent observations. A future
        # overlapping locator must be reconciled before updating this pin.
        for older in previous['dependency'].values():
            if (older['unit'],older['target'])==(unit,target):
                a,b=older['offsets']
                require(end<=a or b<=start)
        supplemental[name]=dict(channel='optical',record=name,unit=unit,region=owners[unit],
            target=target,destination=dest,to=owners[dest],scope=site['scope'],figures=site['figures'],
            proof=seal(row),replaces=seal(edge),basis=row['basis'],span=[start,end])
        incoming[target].append(name)
        outgoing[unit].append(name)
    require(not links and not missing)
    require(len(ids['dependencies'])==len(previous['dependency'])+
            sum(ch=='dependency' for ch,_ in held))
    for marker in ids['dependencies']:
        name=marker['id']
        if marker['status']=='withheld':
            require(held['dependency',name]['unit']==marker['unit'])
        else:
            old=previous['dependency'][name]
            require(old['unit']==marker['unit'] and reverse[marker['target']]==old['target'])
            require(name in ids['anchors'][marker['target']]['markers'])
    return dict(format='andnd.connection-evidence.1',authority='authoring-only',permissions=[],
        revision=edition,parents=list(PARENTS),optical=supplemental,held=list(held.values()),
        records=obligations,unlocated=unlocated,ingress=dict(incoming),egress=dict(outgoing))


class Overlay:
    """Private authoring references only, never game commands."""
    def __init__(self, expected, revision):
        require(type(expected) is str and re.fullmatch('[a-f0-9]{64}',expected))
        private(BASE,True)
        path=BASE/('connection-'+expected+'.json')
        private(path)
        raw=path.read_bytes()
        require(0<len(raw)<1_000_000 and sha256(raw).hexdigest()==expected)
        data=json.loads(raw)
        require(data['revision']==revision and data['format']=='andnd.connection-evidence.1' and
                data['parents']==list(PARENTS) and data['permissions']==[] and
                data['authority']=='authoring-only' and encode(data)==raw)
        self.head=expected
        self.base=load(BASE_INDEX,revision)
        self._data=data

    def entry(self, record, unit, role):
        require(role in ('source','map') and type(record) is str)
        row=self._data['optical'].get(record)
        require(row and row['unit']==unit)
        return dict(row,figures=list(row['figures']),span=list(row['span']),authority='reference-only',
                    revision=self.base.revision,head=self.head,permissions=[])

    def citations(self,target,role):
        rows=self.base.citations(target,role)
        for ident in self._data['ingress'].get(target,[]):
            rows.append(self.entry(ident,self._data['optical'][ident]['unit'],role))
        return rows

    def verify(self,role,item):
        require(type(item) is dict)
        if item.get('channel')!='optical':
            return self.base.verify(role,item)
        expected=self.entry(item.get('record'),item.get('unit'),role)
        require(encode(expected)==encode(item))
        return expected
