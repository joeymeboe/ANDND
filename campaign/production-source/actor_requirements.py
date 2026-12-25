"""Reconcile profile-level review evidence. No gameplay or inferred permissions."""
from collections import Counter,defaultdict
import re

from actor_fields import A,L,g,ROSTER,optical,require,r,text_at
from actor_optical import SOURCE
from atlas_clauses import CLAIMS
LINES='22a5ee45fd93cb7bd399781d10508636bdf38659a66ae860c42a32ce10733bb2'
RECORD='actor-contracts-v1.json'

# A contract describes one isolated comparison. Costs and expiry here are
# limited to the journal under test. The production binding is always absent.
# Columns are trigger, timing, eligible input, cost, outcome, expiry, owner.
CONTRACTS={
 'ability':('check','round','known-score','check','threshold','receipt','rules'),
 'skill':('check','round','trained-skill','check','threshold','receipt','rules'),
 'save':('check','round','trained-save','check','threshold','receipt','rules'),
 'rating':('import','load','printed-band','none','proficiency','profile','rules'),
 'threshold':('import','load','formula','none','comparison','profile','rules'),
 'slot':('reserve','round','available-level','one-on-accept','debit-only','fixture','actors'),
 'sense':('range','visit','printed-mode','none','range-only','receipt','actors'),
 'ward':('ward','visit','listed-condition','none','positive-only','receipt','actors'),
 'speed':('move','round','alternate-mode','shared-feet','spent','round','actors'),
 'still':('stationary','round','idle','none','appearance-only','action-or-move-or-arrival','actors'),
 'keen':('perception','visit','printed-sense','none','bonus-only','receipt','rules'),
 'passive':('perception','visit','ordinary','none','threshold','receipt','rules'),
 'resistance':('failed-save','decision','failed-owner','one-on-accept','override','fixture','actors'),
}
# These are triage cues. They can occur in examples or unrelated prose.
# No count here can prove that a person, event or mechanic is required.
CUES={
 'guard':('if','unless','except','instead','while','when','whenever','only'),
 'timing':('turn','round','action','actions','reaction','reactions','bonus action'),
 'scope':('target','targets','within','choose','other creature'),
 'cost':('cost','costs','spend','spends','use','uses','recharge','once','per day','day'),
 'resolution':('saving throw','saving throws','check','attack roll','advantage','disadvantage','dc'),
 'transition':('incapacitated','drops','dies','reduced','regains','becomes','changes','returns','transforms'),
 'expiry':('until','ends','expires','duration','hours','hour','minutes','minute','rest','dawn','dusk')
}
DIMENSIONS=('trigger','timing','eligible','cost','resolution','expiry','owner')

def compile_profile(unit,prior,base,extras,marks):
    body=text_at(unit,prior['evidence'])
    start,stop=(prior['evidence'][k] for k in ('start','end'))
    require(r.seal(prior)==base['source'] and prior['unit']==base['unit'])
    assertions=[]
    def bind(kind,q):
        assertions.append(dict(kind=kind,proof=r.seal(q),contract=r.seal(CONTRACTS[kind])))
    for q in base['scores']:bind('ability',q)
    for q in base['features']:bind(q['kind'],q)
    for kind in ('passive','resistance'):
        if prior[kind]:bind(kind,prior[kind])
    for q in extras:
        require(q['profile']==base['source'] and q['unit']==base['unit'])
        for f in q['additions']:bind(f['kind'],dict(source=r.seal(q),value=f))
    holds=[]
    for q in base['holds']:
        links=[r.seal(v) for v in extras if v['kind']==q['kind']]
        require(len(links)<=1)
        holds.append(dict(proof=r.seal(q),supplements=links,status='held'))
    # Keep a digest for every interval including fragments without cues.
    # Printed abbreviations break some fragments. Use exact ranges only.
    intervals=[]
    for m in re.finditer(r'[^.!?]*[.!?]+|[^.!?]+$',body):
        a,b=m.span()
        hits=[]
        for role,forms in CUES.items():
            pattern=r'\b(?:'+'|'.join(map(re.escape,sorted(forms,key=len,reverse=True)))+r')\b'
            for word in re.finditer(pattern,m[0],re.I):
                left=start+a+word.start()
                hits.append(dict(role=role,proof=r.proof(unit,left,left+len(word[0]))))
        intervals.append(dict(span=r.proof(unit,start+a,start+b),hits=hits))
    require(intervals[0]['span']['start']==start and intervals[-1]['span']['end']==stop)
    links=[]
    for q in marks:
        if q['offset']>=stop or q['end']<=start:continue
        a,b=q['span']
        require(A.pin(unit['text'][a:b])==q['sentence'])
        state='contained' if start<=a and b<=stop else 'boundary'
        links.append(dict(proof=r.seal(q),kind=q['kind'],state=state,
                          interval=r.proof(unit,max(a,start),min(b,stop))))
    return dict(owner=prior['id'],source=base['source'],scope=prior['evidence'],
                contracts=assertions,holds=holds,fragments=intervals,links=links,
                production=False,review='required')

def build():
    units,_,_=L.inputs()
    claims=A.trusted('atlas-claims',CLAIMS)
    base=A.trusted('actor-fields-v1',SOURCE)
    lines=A.trusted('actor-lines-v1',LINES)
    require(not any(v['permissions'] for v in (claims,base,lines)) and lines['parent']==SOURCE)
    old={q['id']:q for q in A.trusted('roster-v2',ROSTER)['profiles']}
    cues=defaultdict(list)
    for q in claims['markers']:cues[q['unit']].append(q)
    profiles=[]
    for p in base['profiles']:
        owner=p['owner']
        extras=[q for q in lines['records'] if q['owner']==owner]
        profiles.append(compile_profile(units[p['unit']],old.pop(owner),p,extras,cues[p['unit']]))
    require(not old)
    return dict(format=1,authority='review-only',permissions=[],profiles=profiles,
        parents=[ROSTER,SOURCE,LINES,CLAIMS],
        contracts={k:dict(zip(DIMENSIONS,v,strict=True)) for k,v in CONTRACTS.items()})

def summary(record):
    rows=record['profiles']
    fragments=[v for p in rows for v in p['fragments']]
    return dict(profiles=len(rows),contracts=len(record['contracts']),
                comparisons=sum(len(p['contracts']) for p in rows),fragments=len(fragments),
                flagged=sum(bool(v['hits']) for v in fragments),
                signals=dict(Counter(t['role'] for v in fragments for t in v['hits'])),
                linkedMarkers=dict(Counter(v['state'] for p in rows for v in p['links'])),
                parentHolds=sum(len(p['holds']) for p in rows),
                productionBindings=sum(p['production'] for p in rows))
