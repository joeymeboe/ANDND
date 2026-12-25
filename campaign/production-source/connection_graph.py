"""Reconcile page-layer references, role locators and spatial assignments.

The product is a private editor index. An arrow means "inspect the cited
evidence". No path in this graph can create a movement or story action.
"""
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile
import json
import os
import re

from roster_v2 import BASE, PRIVATE, context, encode, private, require, seal, sources
from atlas import originals, pin, trusted
from atlas_views import AUDIT, POSITIONS, CLAIMS

REGIONAL = 'afe8897e0e215614dea39bdc06fa161575d50ff5f51c5a9c0d9c9d564b635a4b'
ROSTER = 'c763de72a8cbd84ba88fb50f2889a1467cd784df364b852e35cd6dda3b027357'
SURVEYS = 'c07bcad6949682da81aaebf1f9f95e98afcff5c05be66c406a71a00cb7332747'
ANCHORS = '18fd8aac574744b24715898a938b52817d7011ff668c4962138a535679c73f66'


def surveys(revision):
    folder = PRIVATE/'production-maps'
    private(folder, True)
    require(re.fullmatch('[a-f0-9]{64}',revision))
    path = folder/('survey-groups-'+revision+'.json')
    private(path)
    raw = path.read_bytes()
    require(sha256(raw).hexdigest()==SURVEYS)
    data=json.loads(raw)
    require(data['revision']==revision and data['authority']=='review-only' and not data['approvals'])
    return data


def positions(layer):
    """Map original glyph indices to the reader's whitespace-normalized layer."""
    lookup={}
    n=0
    for m in re.finditer(r'\S+',layer):
        for i in range(m.start(), m.end()):
            lookup[i]=n
            n+=1
        n+=1
    return lookup


def compile_index():
    src=sources()
    units,owners,_=context(src)
    original,_,layers=originals()
    require(original==units)
    source=src['atlas']
    region=trusted('regions-v2',REGIONAL)
    cast=trusted('roster-v2',ROSTER)
    audit=trusted('atlas-audit',AUDIT)
    claims=trusted('atlas-claims',CLAIMS)
    geometry=trusted('atlas-positions',POSITIONS)
    keys=trusted('anchors',ANCHORS)
    revision=source['revision']
    survey=surveys(revision)
    require(all(data['revision']==revision for data in (audit,claims,geometry,keys)))
    require(not any(data['permissions'] for data in (audit,claims,geometry)))
    require(region['cast']==ROSTER and region['authority']==cast['authority']=='rehearsal-only')
    leads={v['id'] for v in survey['leads']}
    require(len(leads)==33)
    sites={}
    for row in survey['scopes']:
        require(row['model'] is None and set(row['figures'])<=leads)
        for name in row['keys']:
            require(name not in sites)
            sites[name]=row
    anchors={}
    for key in keys['keys']:
        name,unit=key['id'],key['unit']
        site=sites[name]
        require(site['region']==owners[unit] and name in units[unit]['keys'])
        anchors[key['kind']+'/'+name]=dict(area=owners[unit],scope=site['id'],unit=unit,
            figures=site['figures'],source=seal(site))
    require(len(anchors)==len(sites)==536)
    for row in survey['regions']:
        require(row['approved'] is False)
        section=row['id']
        require(set(row['withheld'])=={l['id'] for l in region['links']
                if l['region']==section and l['destination'] is None})
        require(set(row['bindings'])=={t['id'] for t in region['tests'] if t['region']==section})
    appointments=defaultdict(list)
    for frame in region['tests']:
        appointments[frame['unit']].append(frame)
    names=defaultdict(list)
    for mention,appearance in zip(cast['mentions'],src['roster']['appearances'],strict=True):
        require(mention['unit']==appearance['unit'] and seal(appearance)==mention['reference'])
        if mention['identity']:
            require(mention['state']=='lexical')
            names[mention['unit']].append((appearance,mention['id']))
    targets={}
    for catalog in (source['targets'],audit['targets']):
        for target,row in catalog.items():
            k=row['unit']
            require(k in units)
            mapped=anchors.get(target)
            if mapped:
                require(mapped['unit']==k and mapped['area']==owners[k])
            record=dict(unit=k,region=owners[k],kind=row['kind'],scope=mapped['scope'] if mapped else None)
            require(targets.setdefault(target,record)==record)
    exact=defaultdict(list)
    spans={}
    for k in units:
        spans[k]=positions(layers[k]['layer'])
    primary={}
    held=[]
    for link,edge in zip(region['links'],source['edges'],strict=True):
        name=edge['id']
        unit=edge['unit']
        require(link['proof']==seal(edge) and link['id']==name and link['region']==owners[unit])
        if edge['state']=='withheld':
            require(not link['to'] and not edge['target'] and not edge['destination'])
            held.append(dict(channel='original',unit=unit,id=name,proof=seal(edge)))
            continue
        endpoint=edge['target']
        require(targets[endpoint]['unit']==link['destination']==edge['destination'])
        layer=layers[unit][edge['basis']]
        left,right=edge['offset'],edge['end']
        require(pin(layer)==edge['source'] and pin(layer[left:right])==edge['token'])
        offsets=None
        if edge['basis']=='layer':
            table=spans[unit]
            offsets=[table[left],table[right-1]+1]
            require(' '.join(layer[left:right].split())==units[unit]['text'][slice(*offsets)])
            exact[(unit,endpoint)].append((name,offsets))
        primary[name]=dict(unit=unit,region=owners[unit],target=endpoint,
            proof=link['proof'],basis=edge['basis'],offsets=offsets)
    context_index=defaultdict(list)
    for marker,row in audit['markers'].items():
        if row['kind']!='dependency':
            context_index[(row['unit'],row['pin'],tuple(row['span']))].append(marker)
    links={}
    matched={}
    for claim in claims['markers']:
        if claim['kind']!='dependency':
            continue
        unit,ident=claim['unit'],claim['id']
        alt=audit['markers'][ident]
        require(alt['unit']==unit and alt['span']==claim['span'] and alt['kind']=='dependency')
        lo,hi=alt['span']
        require(pin(units[unit]['text'][lo:hi])==alt['pin']==claim['sentence'])
        position=geometry['pages'][unit]['spans'][alt['position']]
        require(position['kind']=='dependency' and position['offset']==claim['offset'] and
                position['state']=='located' and all(len(v)==2 for v in position['lines']))
        if 'target' not in alt:
            held.append(dict(channel='dependency',unit=unit,id=ident,proof=seal(alt)))
            continue
        target=alt['target']
        require(target in targets and ident in audit['targets'][target]['uses'])
        # Same target and page are insufficient. The locator must contain
        # or be contained in the exact span in the original PDF text.
        left,right=claim['offset'],claim['end']
        candidates=[name for name,(a,b) in exact[unit,target]
                    if (left<=a<b<=right or a<=left<right<=b)]
        duplicate=candidates[0] if len(candidates)==1 else None
        if duplicate:
            require(duplicate not in matched)
            matched[duplicate]=ident
        mentions=[mid for m,mid in names[unit] if lo<=m['start']<m['end']<=hi]
        checks=[m['id'] for m in appointments[unit] if lo<=m['offset']<m['end']<=hi]
        peers=context_index[unit,claim['sentence'],tuple(alt['span'])]
        own=owners[unit]
        links[ident]=dict(unit=unit,region=own,target=target,original=duplicate,
            proof=seal(alt),position=alt['position'],span=alt['span'],offsets=[left,right],
            related=peers,mentions=mentions,checks=checks)
    incoming=defaultdict(list)
    outgoing=defaultdict(list)
    # A co-located pair keeps both citations but contributes a single
    # obligation. Keep identities from the two numbering systems separate.
    for channel,rows in [('original',primary),('dependency',links)]:
        for name,row in rows.items():
            if channel=='original' and name in matched:
                continue
            identity=[channel,name]
            outgoing[row['unit']].append(identity)
            incoming[row['target']].append(identity)
    return dict(format='andnd.connection-review.1',authority='authoring-only',permissions=[],
        revision=revision,parents=[REGIONAL,ROSTER,AUDIT,POSITIONS,CLAIMS,SURVEYS,ANCHORS],
        anchors=anchors,targets=targets,original=primary,dependency=links,held=held,
        ingress=dict(incoming),egress=dict(outgoing))


def publish(book):
    """Keep an immutable owner-only index. Never change the shared map register."""
    private(BASE,True)
    require(book['authority']=='authoring-only' and book['permissions']==[])
    target=BASE/('connection-'+seal(book)+'.json')
    if not target.exists():
        with NamedTemporaryFile(dir=BASE,prefix='connection-',delete=False) as tmp:
            try:
                tmp.write(encode(book))
                tmp.flush()
                os.fsync(tmp.fileno())
                try:
                    os.link(tmp.name,target)
                except FileExistsError:
                    # Concurrent immutable publication must agree below.
                    pass
            finally:
                Path(tmp.name).unlink(missing_ok=True)
    private(target)
    require(target.read_bytes()==encode(book))
    return seal(book)


class Index:
    """Read an independently pinned private index. Returned rows are copies.

    The caller pins both the original source edition and the index digest.
    Screen selection changes the editor fields only. It is never an audience
    grant and this reader must not be used for a player-facing projection.
    """
    def __init__(self, raw, expected, revision):
        require(type(raw) is bytes and 0<len(raw)<4_000_000 and sha256(raw).hexdigest()==expected)
        data=json.loads(raw)
        require(data['revision']==revision and data['format']=='andnd.connection-review.1' and
                data['authority']=='authoring-only' and data['permissions']==[] and
                data['parents']==[REGIONAL,ROSTER,AUDIT,POSITIONS,CLAIMS,SURVEYS,ANCHORS] and
                encode(data)==raw)
        self._data=data
        self.head=expected
        self.revision=revision

    def entry(self, channel, name, unit, role):
        require(channel in ('original','dependency') and role in ('source','map','story'))
        row=self._data[channel].get(name)
        require(row and row['unit']==unit)
        target=self._data['targets'][row['target']]
        require(role=='source' or (role=='map')==(target['scope'] is not None))
        result=dict(format=1,authority='reference-only',revision=self.revision,
                    head=self.head,channel=channel,record=name,unit=unit,proof=row['proof'],
                    region=row['region'],target=row['target'],destination=target['unit'],
                    to=target['region'],permissions=[])
        if target['scope'] is not None:
            site=self._data['anchors'][row['target']]
            result.update(scope=site['scope'],figures=list(site['figures']))
        if row.get('original'):
            original=self._data['original'][row['original']]
            require(original['unit']==unit and original['target']==row['target'])
            result.update(coLocated=dict(record=row['original'],proof=original['proof']))
        if channel=='dependency' and role!='map':
            # These are observations in the same sentence. They do not
            # establish a required trigger or a unique continuing person.
            result.update(context=dict(checks=list(row['checks']),markers=list(row['related']),
                                       mentions=list(row['mentions'])))
        return result

    def citations(self, target, role):
        require(target in self._data['targets'] and role in ('source','map','story'))
        record=self._data['targets'][target]
        require(role=='source' or (role=='map')==(record['scope'] is not None))
        return [self.entry(channel,name,self._data[channel][name]['unit'],role)
                for channel,name in self._data['ingress'].get(target,[])]

    def verify(self, role, item):
        require(type(item) is dict and type(item.get('record')) is str and type(item.get('unit')) is str)
        expected=self.entry(item.get('channel'),item['record'],item['unit'],role)
        require(encode(expected)==encode(item))
        return expected


def load(expected,revision):
    require(isinstance(expected,str) and re.fullmatch('[0-9a-f]{64}',expected))
    private(BASE,True)
    path=BASE/('connection-'+expected+'.json')
    private(path)
    return Index(path.read_bytes(),expected,revision)
