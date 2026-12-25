"""Apply whole-source gates to actor-specific review cues across source groups.

A cue is a reference for a private editor, never an occurrence, direct quote,
placement, travel right, automatic witness or a fact for an in-world agent.
"""
import re
from collections import Counter,defaultdict

import atlas_conditions as conditions
import atlas_predicates as predicates
from atlas_assignments import SITES
from atlas import L,require,pin,trusted,g
from actor_registry import DIRECT
from actor_fields import ROSTER

EXCLUDE=re.compile(r'\b(?:if|unless|while|when|whether|may|can|might|should|would|otherwise|except|after|once|before|until|instead)\b|[;:"“”?!(){}]',re.I)
FORM=re.compile(r' [a-z]+s ')
HEAD=re.compile(r'(?:[Tt]he |[Aa]n? )?')

def build():
    units,layout,_=L.inputs()
    idx=predicates.lexicon(units,layout)
    pages=predicates.stored()['pages']
    sites=trusted('actor-sites-v1',SITES)
    cast=trusted('roster-v2',ROSTER)
    by={p['id']:p for p in cast['profiles']}
    guarded=predicates.verified()
    basic=conditions.checked()
    groups=predicates.graph()['records']['sites']
    effects=defaultdict(list)
    for i,r in basic['rows'].items():
        c=basic['contexts'][r['context']]
        effects[c['unit']].append((i,r['effect']))
    for i,r in guarded['added'].items():
        if not r['directive']:effects[r['unit']].append((i,r['consequence']))
    marks=defaultdict(list)
    for c in basic['contexts'].values():marks[c['unit']].append((c['start'],c['end']))
    choices={};held=Counter()
    for group in sites['groups'].values():
        for page in group:
            k=page['unit'];text=units[k]['text']
            for site in page['sites']:
                if not site['lexical']:continue
                q=site['evidence'];a,b=q['start'],q['end']
                person=by[site['lexical']]
                require(q['digest']==pin(text[a:b]) and site['visual']['status']=='supported')
                linked=[(i,c) for i,c in effects[k] if c['start']<=a<b<=c['end']]
                if len(linked)>1:
                    held['ambiguous']+=1;continue
                if linked:
                    gate,c=linked[0]
                    left,right=c['start'],c['end']
                    proof=c['proof']
                elif site['context'] in ('direct-action','direct-speech'):
                    gate=None
                    left=text.rfind('. ',0,a);right=text.find('.',b)
                    if left<0 or right<0 or any(x<right and left+2<y for x,y in marks[k]):
                        held['unresolved-gate']+=1;continue
                    left+=2
                    c=conditions.span(pages[k],idx[k],text,left,right)
                    proof=c and c['proof']
                else:
                    held['no-direct-role']+=1;continue
                if person['category']!='individual' or person['unit']==k or not proof or not proof['allOptical']:
                    held['scope-or-reading']+=1;continue
                if not HEAD.fullmatch(text[left:a]) or EXCLUDE.search(text[b:right]):
                    held['qualified-or-indirect']+=1;continue
                direct=DIRECT.match(text,b)
                if not direct and not (gate and FORM.match(text,b)):
                    held['unspecified']+=1;continue
                if right-left>360 or not (c['start']==left and c['end']==right):
                    held['fragment']+=1;continue
                if any(left<=h['start']<right for h in pages[k]['headings']):
                    held['heading']+=1;continue
                require(c['pin']==pin(text[left:right]))
                choices[site['id']]=dict(owner=person['id'],unit=k,group=groups[k]['group'],marker=gate,
                    effect=c['pin'],source=g.checksum(site),proof=g.checksum(c),span=[left,right],
                    role=direct.lastgroup if direct else 'subject')
    return dict(format=1,authority='private-comparison',permissions=[],revision=layout['revision'],
        sources=[SITES,ROSTER,predicates.PREDICATES,conditions.CONDITIONS],
        choices=choices,held=dict(held))

class Cues:
    """Scoped private editor protocol. The caller supplies no actor or text."""
    def __init__(self,role):
        require(role=='editor')
        self.data=build()
        self._readers={}
    def offer(self,key):
        require(type(key) is str and key in self.data['choices'])
        row=self.data['choices'][key]
        group=row['group']
        if row['marker']:
            if group not in self._readers:
                self._readers[group]=predicates.Interpreter('editor',self.data['revision'],group)
            origin=self._readers[group].offer(row['marker'])
        else:origin=None
        return dict(site=key,origin=origin,seal=g.checksum([self.data['sources'],key,row,origin]))
    def compare(self,ticket,values):
        require(type(ticket) is dict and g.encode(ticket)==g.encode(self.offer(ticket.get('site'))))
        row=self.data['choices'][ticket['site']]
        if row['marker']:
            result=self._readers[row['group']].decide(ticket['origin'],values)
            if result['status']!='inspect':
                # A different or unknown branch cannot import this actor.
                return dict(status=result['status'],subject=None,claim=None,permissions=[])
            require(result['comparison']==row['effect'] and not result['permissions'])
        else:require(type(values) is dict and not values)
        return dict(status='inspect',subject=row['owner'],claim=row['effect'],permissions=[])
