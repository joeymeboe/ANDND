"""Compare explicit alternative arms without turning qualification into a grant.

A bare 'otherwise' does not identify a prior claim. Link only a single proved
conditional with its contiguous continuation, on one page in one reading
order. Keep semicolon constructions with extra qualifications unresolved. All evidence is editorial.
"""
import re
import atlas_predicates as P
import atlas_bundle as B
from atlas import L, g, pin, require
from atlas_conditions import span
from atlas_rulebook import bound

PREFIX = re.compile(r'\b(only|even|as|what|wonder|asked|see|know|ask|tell|determine|check|decide|knows|decides) +$',re.I)
DISPUTED = re.compile(r'["“”?!;:<>\ufffd]|\b(?:and if|or if|unless|until|otherwise|however|instead|except|but|whether)\b',re.I)

def build():
    base=P.checked()
    more=P.verified()
    bundle=B.verified()
    claims=P.trusted('atlas-claims',P.CLAIMS)
    marks={m['id']:m for m in claims['markers']}
    units,layout,_=L.inputs()
    rev=layout['revision']
    require(all(v['revision']==rev for v in [base,more,bundle,claims]))
    idx=P.lexicon(units,layout)
    pages=P.stored()['pages']
    held=more['held']
    groups={k:int(n) for n,v in bundle['groups'].items() for k in v['units']}
    pending={e['id']:e for v in bundle['groups'].values() for e in v['records']
             if e['kind']=='cue-condition' and e['state']=='withheld'}
    require(set(pending)=={g.checksum(['cue-condition',marks[i]['unit'],i]) for i in held})
    ends={(v['unit'],v['end']):sid for sid,v in base['contexts'].items()}
    veto={v['id'] for v in P.graph()['dependencies'] if v['status']!='linked'}
    classified={};pairs={};owners={}
    review={
        'reference':'verify-destination',
        **dict.fromkeys(('position','layout','heading','fragment','antecedent','operator'),'verify-layout'),
        **dict.fromkeys(('quoted','qualifier','unknown-subject','unsafe-fragment'),'verify-speaker-and-scope'),
        **dict.fromkeys(('previous-branch','embedded-pair','three-or-more','operator-pair',
                         'multiple-subjects','composite'),'verify-logical-dependence'),
        **dict.fromkeys(('postposed-list','ambiguous-list','missing-separator',
                         'embedded-clause','ambiguous-tail'),'verify-clause-boundary')
    }
    for i,h in held.items():
        c=base['contexts'][h['context']]
        m=marks[i];k=m['unit'];body=units[k]['text'];a,b=m['span'];s=m['offset'];e=m['end']
        entry=pending[g.checksum(['cue-condition',k,i])]
        require(c['sentence']==pin(body[a:b])==m['sentence'] and c['unit']==k and entry['role']=='story')
        owners[i]=dict(prior=g.checksum(entry),context=h['context'],group=groups[k],
                       reason=h['reason'],disposition=review[h['reason']])
        def prove(x,y):
            z=span(pages[k],idx[k],body,x,y)
            return z if z and z['proof']['allOptical'] else None
        if m['mode']=='positive' and (qualifier:=PREFIX.search(body[a:s])):
            proof=prove(a+qualifier.start(),e)
            if not proof:continue
            word=qualifier[1].casefold()
            kind={'only':'necessary','even':'concessive','as':'simile'}.get(word,'indirect')
            classified[i]=dict(mode=kind,evidence=proof)
            owners[i]['disposition']='qualifier-only'
            continue
        if m['mode']!='alternative' or not body[e:b].startswith(', ') or body[b-1]!='.':continue
        if veto.intersection(c['markers']):continue
        alt=body[e+2:b-1]
        if not P.safe(alt) or DISPUTED.search(alt):continue
        gates=[j for j in c['markers'] if marks[j]['kind']=='condition']
        if a==s and gates==[i]:
            prev=ends.get((k,len(body[:a].rstrip())))
            if not prev:continue
            context=base['contexts'][prev]
            gates=[j for j in context['markers'] if marks[j]['kind']=='condition']
            if len(gates)!=1:continue
            authority=gates[0]
            if authority not in base['rows'] or authority in more['overrides']:continue
            rule=base['rows'][authority]
            start=context['start']
            if rule['mode']!='positive' or rule['unlinked'] or DISPUTED.search(body[start:context['end']]):continue
            if body[context['end']:a]!=' ':continue
            yes=rule['effect'];term=rule['cause']
            if not all(v['proof']['allOptical'] for v in (yes,term)):continue
            mechanism='adjacent'
        else:continue
        whole=prove(start,b)
        no=prove(e+2,b-1)
        if not (whole and no) or yes['pin']==no['pin']:continue
        if any(start<=q['start']<b for q in pages[k]['headings']):continue
        require(authority not in pairs and i not in pairs)
        pairs[i]=dict(unit=k,authority=authority,term=term,yes=yes,no=no,whole=whole,mode=mechanism)
        owners[i]['disposition']='alternative-arm'
    require(not set(classified).intersection(pairs))
    return dict(format='alternatives.1',revision=rev,inputs=[B.BUNDLE,P.PREDICATES,P.CONDITIONS],
                permissions=[],authority='comparison-only',owners=owners,qualifiers=classified,pairs=pairs)

ALTERNATIVES="c2c71a0bb6f652ffdb69019d4592618aa6620cd1678d6c82c8a8d2b042753317"

def verified():
    return bound('alternatives',ALTERNATIVES)

class Comparison:
    def __init__(self,role,revision,group):
        data=verified()
        require(role=='editor' and revision==data['revision'] and type(group) is int and 0<=group<25)
        self._offers={}
        for i,pair in data['pairs'].items():
            if data['owners'][i]['group']!=group:continue
            token=g.checksum([ALTERNATIVES,role,revision,group,i,pair])
            self._offers[token]=pair

    def offer(self,identifier):
        require(type(identifier) is str and identifier in self._offers)
        return dict(token=identifier,term=self._offers[identifier]['term']['pin'])

    def cases(self):
        return [self.offer(i) for i in self._offers]

    def decide(self,offer,value):
        require(type(offer) is dict and offer==self.offer(offer.get('token')))
        require(value is None or type(value) is bool)
        rule=self._offers[offer['token']]
        if value is None:return dict(status='pending',comparison=None,permissions=[])
        return dict(status='inspect',comparison=rule['yes' if value else 'no']['pin'],permissions=[])
