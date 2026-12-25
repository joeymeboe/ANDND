"""Resolve lexical variants to an editor reference, never an actor grant."""
from collections import defaultdict
import re
from actor_fields import ROSTER
from atlas_assignments import SITES
from atlas import g,L,pin,require,trusted
from atlas_conditions import span
from atlas_lexicon import lexicon,LEXICON,readings,INVENTORY
from atlas_review3 import stored,REVIEW
from atlas_rulebook import bound
from roster import fold,surfaces
import roster_v2 as source

def build():
    src=source.sources()
    roster=src['roster']
    approved=src['roster-review']['entries']
    profiles={x['id']:x for x in approved}
    aliases=surfaces(approved)
    us,layout,_=L.inputs()
    pages=stored()['pages'];index=lexicon(us,layout)
    optical=readings(us,layout)
    cast=trusted('roster-v2',ROSTER)
    current=trusted('actor-sites-v1',SITES)
    sites={signal['binding']['mention']:q for batch in current['groups'].values() for sheet in batch for q in sheet['sites']
           for signal in q['signals'] if signal['kind']=='profile'}
    rows=roster['appearances']
    require(len(rows)==len(sites)==len(cast['mentions']))
    per=defaultdict(list)
    for pos,x in enumerate(rows):per[x['unit']].append((pos,x))
    out={}
    for pos,(x,m) in enumerate(zip(rows,cast['mentions'],strict=True)):
        k=x['unit'];a=x['start'];b=x['end'];text=us[k]['text'];name=x['candidates'][0]
        require(len(x['candidates'])==1 and m['unit']==k and x['source']==us[k]['pin'])
        site=sites[m['id']]
        require(site['evidence']['start']==a and site['evidence']['end']==b and site['evidence']['digest']==pin(text[a:b]))
        raw=fold(text[a:b])
        require(len(aliases[raw])==1 and aliases[raw][0][0]==name)
        variant=aliases[raw][0][1]
        def entry(kind,context=None,proof=None):
            out[m['id']]=dict(unit=k,scope=kind,source=g.checksum(x),basis=g.checksum(site),
                    parent=context,proof=proof,reference=name if kind in ('earlier','optical','possessive','same-sentence') else None)
        if m['identity']:
            require(m['identity']==name and x['pattern'] in ('title','plural'))
            entry('earlier');continue
        if x['pattern']=='nested':
            enclosing=[(n,z) for n,z in per[k] if z['start']<=a and b<=z['end'] and z!=x]
            if len(enclosing)!=1:entry('overlap');continue
            n,z=enclosing[0]
            if (z['candidates']!=[name] or not cast['mentions'][n]['identity'] or
                sites[cast['mentions'][n]['id']]['visual']['status']!='supported'):
                entry('overlap');continue
            entry('subspan',cast['mentions'][n]['id']);continue
        if x['pattern']=='possessive' and fold(text[b:b+2])=="'s":b+=2
        proof=span(pages[k],index[k],text,a,b)
        if not proof or not proof['proof']['allOptical']:entry('optical-dispute');continue
        i,j=proof['proof']['indices']
        image_words=optical[k]['layers'][0]['words']
        observed=fold(' '.join(image_words[v[6]][5] for v in index[k]['spans'][i:j]))
        if observed.strip('“”[]().,:;!?')!=fold(text[a:b]):entry('full-word');continue
        if x['pattern']=='possessive':
            # A possessive indicates attribution, not presence. Require the
            # complete suffix to agree with the optical word at the same site.
            if not x['second'] or not fold(text[a:b]).endswith("'s"):
                entry('suffix');continue
            entry('possessive',proof=proof);continue
        if x['pattern']=='layer':
            require(variant in ('title','plural'))
            if site['visual']['status']!='supported':entry('alignment');continue
            entry('optical',proof=proof);continue
        require(x['pattern']=='short' and variant=='short' and profiles[name]['classOf']=='individual')
        if not x['second'] or site['visual']['status']!='supported':
            entry('alignment');continue
        # A compatible surname alone cannot identify anyone. Require an exact
        # preceding full title in the same sentence and no other named subject.
        start=max(text.rfind(c,0,a) for c in '.;!?“”:"')+1
        nearby=[(i,t) for i,t in per[k] if start<=t['start'] and t['end']<=a and t['pattern']!='nested']
        anchors=[i for i,t in nearby if t['pattern']=='title' and t['candidates']==[name]]
        if len(anchors)!=1 or any(t['candidates']!=[name] for i,t in nearby):
            entry('missing-or-competing-identity');continue
        parent=cast['mentions'][anchors[0]]
        first=rows[anchors[0]];l=first['start'];tail=text[first['end']:a]
        if (parent['identity']!=name or len(tail)>180 or not tail.strip() or
            re.search(r'\b[A-Z][a-z]+|\b(?:other|another|named|alias|also called)\b',tail) or
            any(l<h['start']<b for h in pages[k]['headings'])):
            entry('subject-change');continue
        bridge=span(pages[k],index[k],text,l,b)
        if not bridge or not bridge['proof']['allOptical']:entry('bridge-dispute');continue
        entry('same-sentence',parent['id'],bridge)
    require(len(out)==len(rows))
    return dict(format='actor-variants.1',inputs=[source.BASIS,ROSTER,SITES,REVIEW,LEXICON,INVENTORY],
                revision=layout['revision'],authority='editor-only',permissions=[],rows=out)

VARIANTS='177352bba4f73e67d56a04c37ca5b5a56e82432e6dc8ac9a630741129f0b4d0c'

class Directory:
    def __init__(self,role,revision):
        require(role=='editor')
        d=bound('actor-variants',VARIANTS)
        require(d['revision']==revision)
        self._sites=d['rows']

    def offer(self,mention,unit):
        require(type(mention) is str and mention in self._sites)
        e=self._sites[mention]
        require(type(unit) is str and unit==e['unit'] and e['reference'] is not None)
        return dict(position=mention,unit=unit,kind=e['scope'],receipt=g.checksum([VARIANTS,mention,e]))

    def related(self,first,second):
        entries=[]
        for receipt in (first,second):
            require(type(receipt) is dict and g.encode(receipt)==g.encode(self.offer(receipt.get('position'),receipt.get('unit'))))
            entries.append(self._sites[receipt['position']])
        require(first['position']!=second['position'])
        return dict(sameReference=entries[0]['reference']==entries[1]['reference'],permissions=[])
