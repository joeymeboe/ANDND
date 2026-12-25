"""Verify a grammatical subject only. No clause disposition is promoted."""
from collections import defaultdict
import re
import actor_review31 as actors
import atlas_predicates as P
import atlas_expiries as X
import atlas_alternatives as A
from atlas import L,g,require,trusted
from atlas_rulebook import bound
from atlas_ocr import seal

RECORD='actor-review-conditions.json'
PAIR=re.compile(r' and (?:the|its|his|her|their|a|an) [a-z]+ [a-z]+ (?:fight|stand|leave|serve|watch|speak|start|await|reach) ')
def build():
    recent=actors.verified()
    old=bound('actor-variants',actors.VARIANTS)
    people=trusted('roster-v2',actors.ROSTER)
    sites=trusted('actor-sites-v1',actors.SITES)
    prior=A.verified();expires=X.verified()
    us,layout,_=L.inputs();pages=P.stored()['pages'];idx=P.lexicon(us,layout)
    earlier=P.verified();base=P.checked()
    marks={z['id']:z for z in trusted('atlas-claims',P.CLAIMS)['markers']}
    queue={i:r for i,r in earlier['held'].items() if r['reason']=='unknown-subject'
           and i not in expires['rows'] and prior['owners'][i]['disposition']=='verify-speaker-and-scope'}
    require(len(queue)==34)
    profiles={r['id']:r for r in people['profiles']}
    named=defaultdict(list)
    for group in sites['groups'].values():
        for page in group:named[page['unit']].extend(page['sites'])
    accepted={};missing={}
    for i,e in queue.items():
        c=base['contexts'][e['context']];m=marks[i]
        k=c['unit'];s=us[k]['text'];a,b=m['span'];z=m['offset']
        require([a,b]==[c['start'],c['end']] and c['sentence']==m['sentence']==P.pin(s[a:b]))
        require(m['unit']==k and P.parse(s,a,b,[m])=='unknown-subject')
        def optical(l,h):
            proof=P.span(pages[k],idx[k],s,l,h)
            return proof if proof and proof['proof']['allOptical'] else None
        subjects=[];new=[]
        for r in named[k]:
            left,right=r['evidence']['start'],r['evidence']['end']
            if not a<=left<right<=z:continue
            for signal in r['signals']:
                if signal['kind']!='profile':continue
                mid=signal['binding']['mention']
                if mid in recent['references']:new.append(mid)
                v=old['rows'][mid]
                if not v['reference']:continue
                require(v['basis']==g.checksum(r))
                if r['lexical']==v['reference'] and r['visual']['status']=='supported' and v['scope']=='earlier':
                    subjects.append((left,right,mid,v['reference'],r))
        require(not new)
        missing[i]=dict(context=e['context'],reason='no-verified-subject',source=g.checksum(m))
        if not subjects:continue
        missing[i]['reason']='reference-only'
        if len(subjects)!=1 or m['mode']!='termination' or m['related'] or c['markers']!=[i]:continue
        left,right,mid,identity,site=subjects[0]
        if profiles[identity]['category']!='individual':continue
        if s[a:left]!='Both ' or not PAIR.fullmatch(s[right:z]):continue
        if any(h['start']<b and a<h['end'] for h in pages[k]['headings']):continue
        if not re.fullmatch(r' [a-z]+\.',s[m['end']:b]):continue
        proof=[optical(l,h) for l,h in ((a,b),(a,right),(left,right),(right+1,z-1),(z,m['end']),(m['end']+1,b-1))]
        if not all(proof):continue
        missing[i]['reason']='partial-coordination'
        accepted[i]=dict(context=e['context'],unit=k,group=prior['owners'][i]['group'],source=g.checksum(m),
           prior=g.checksum(prior['owners'][i]),mention=mid,identity=identity,actor=g.checksum(profiles[identity]),
           site=g.checksum(site),proofs=proof,other=None,termination=None,permissions=[])
    require(len(accepted)==1)
    return dict(format=1,authority='editor-only',revision=layout['revision'],permissions=[],
        inputs=[P.CLAIMS,P.CONDITIONS,P.PREDICATES,A.ALTERNATIVES,X.EXPIRIES,actors.PIN,
                actors.VARIANTS,actors.ROSTER,actors.SITES],partial=accepted,held=missing)

PIN='de8ce7a79f9e3d7c786877a2b7aa271eba615b48b2e393a953d4d16f8733a077'
def verified():return trusted(RECORD[:-5],PIN)

class Reader:
    def __init__(self,role,revision,group):
        data=verified()
        require(role=='editor' and data['revision']==revision and type(group) is int)
        self._rows={i:row for i,row in data['partial'].items() if row['group']==group}
    def offer(self,marker):
        require(type(marker) is str and marker in self._rows)
        row=self._rows[marker]
        return dict(marker=marker,first=row['mention'],receipt=g.checksum([PIN,row]))
    def compare(self,ticket,identity):
        require(type(ticket) is dict and g.encode(ticket)==g.encode(self.offer(ticket.get('marker'))))
        row=self._rows[ticket['marker']]
        require(row['identity']==identity)
        return dict(status='first-subject-only',other=None,comparison=None,permissions=[])
