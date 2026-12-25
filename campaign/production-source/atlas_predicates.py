"""Reconstruct compound conditions, expiry, exceptions and reading triggers.

This private editor compares whole propositions, never keywords or excerpts
supplied by a player. A quote stays withheld even when the trigger is true.
"""
import re
from atlas import L,g,require,pin,trusted
from atlas_lexicon import lexicon,LEXICON
from atlas_review3 import stored,REVIEW
from atlas_conditions import checked,CONDITIONS,span,CLAIMS,graph,IDENTITIES
from atlas_rulebook import bound

NON_GATE=re.compile(r'\b(?:whether|even if|as if|what if|ask(?:s|ed)? if|know(?:s)? if|see if|determine if|tell if|decide if|wonder(?:s|ed)? if|although|except|otherwise|however|but|instead|only if|unless and until|if and only if|then if)\b',re.I)
DIRECTIVE=re.compile(r'\b(?:read|paraphrase)\b[^.;:!?]{0,86}:',re.I)
SUBJECT=re.compile(r'^(?:the|a|an|he|she|it|they|that|each|all|any|one|this|these|those|there|you|read|have|roll|use|its|his|her|their)\b',re.I)
def piece(body,a,b):
    while a<b and body[a] in ' ,':a+=1
    while b>a and body[b-1] in ' ,.:;':b-=1
    return (a,b)
def safe(s):
    return (2<=len(s.split())<=68 and not re.search(r'[\ufffd{};<>·!?]|\b[A-Z]{4,}\b',s)
        and not NON_GATE.search(s) and s.count('(')==s.count(')') and s.count('[')==s.count(']')
        and not re.search(r'\b(?:and|or|with|from|for|of|the|if|unless|until)$',s,re.I))

def parse(body,start,end,markers):
    first=markers[0]
    if first['mode']=='alternative':return 'previous-branch'
    if len(markers)>2:return 'three-or-more'
    pos=first['offset'];tail=first['end']
    if not body[start].isupper() or body[end-1]!='.':return 'fragment'
    instruction=DIRECTIVE.search(body,start,end)
    directive=False
    if instruction and instruction.start()>=tail and len(markers)==1 and pos==start:
        # The text after the instruction belongs to another display block.
        directive=True;end=instruction.end()
    if ':' in body[start:end-1] or end-start>500:return 'layout'
    if re.search(r'["“”]',body[start:end]):return 'quoted'
    if NON_GATE.search(body[start:end]) and len(markers)==1:return 'qualifier'
    terms=[]
    if pos==start:
        i=body.find(',',tail,end)
        if i<0:return 'missing-separator'
        gate=piece(body,tail,i)
        if not SUBJECT.match(body[i+1:end].strip()) and body.count(',',tail,end)>1:
            return 'ambiguous-list'
        terms.append(gate)
        if len(markers)==2:
            other=markers[1]
            if first['mode']!='positive' or other['mode'] not in ('termination','exception','positive','alternative'):
                return 'operator-pair'
            cut=other['offset']
            if cut<=i or body[i+1:cut].strip().endswith((' and',' or')):return 'multiple-subjects'
            if other['mode']=='alternative':
                if not body[i+1:cut].rstrip().endswith(';') or not body[other['end']:end].startswith(', '):
                    return 'non-exclusive'
            elif ',' in body[other['end']:end]:return 'ambiguous-tail'
            terms.append(piece(body,other['end'],end))
            effect=piece(body,i+1,cut)
        else:effect=piece(body,i+1,end)
    else:
        if len(markers)!=1:return 'embedded-pair'
        if ',' in body[tail:end]:return 'postposed-list'
        if not SUBJECT.match(body[start:pos]):return 'unknown-subject'
        parts=body[start:pos].rstrip(' ,').split(',')
        # An embedded apposition must close before the trailing condition.
        if len(parts) not in (1,3) or not all(len(s.split())>=2 for s in parts):return 'embedded-clause'
        if re.search(r'\b(?:instead|only|then|and|or|even|as|see|determine|know|ask|check) *$',body[start:pos],re.I):
            return 'uncertain-modifier'
        terms.append(piece(body,tail,end));effect=piece(body,start,pos)
    if not all(safe(body[a:b]) for a,b in terms):return 'unsafe-fragment'
    result=body[effect[0]:effect[1]]
    if not (safe(result) or (directive and result.lower() in ('read','paraphrase'))):return 'unsafe-fragment'
    if len(terms)==2 and any(len(re.findall(r'\b(?:and|or)\b',body[a:b],re.I)) for a,b in terms):
        return 'composite'
    return terms,effect,end,directive

def build():
    base=checked()
    us,layout,_=L.inputs()
    pages=stored()['pages'];idx=lexicon(us,layout)
    source=trusted('atlas-claims',CLAIMS)
    marks={m['id']:m for m in source['markers']}
    veto={m['id'] for m in graph()['dependencies'] if m['status']!='linked'}
    additional={};held={};overrides={}
    # The old literal marker can be preceded by an additional operator.
    # A necessary prerequisite is never sufficient authority by itself.
    for i,row in base['rows'].items():
        c=base['contexts'][row['context']]
        k=c['unit'];body=us[k]['text']
        prefix=body[c['start']:row['cue'][0]]
        if row['mode']=='positive' and (match:=re.search(r'\bonly\s+$',prefix,re.I)):
            evidence=span(pages[k],idx[k],body,c['start']+match.start(),row['cue'][1])
            require(evidence)
            overrides[i]=dict(mode='necessary',evidence=evidence,old=g.checksum(row))
    for sid,c in base['contexts'].items():
        markers=sorted([marks[i] for i in c['markers'] if i in base['holds']],key=lambda m:m['offset'])
        if not markers:continue
        k=c['unit'];body=us[k]['text'];p=pages[k]
        a,b=c['start'],c['end']
        require(c['sentence']==pin(body[a:b]) and all(m['span']==[a,b] and m['unit']==k for m in markers))
        ids=[m['id'] for m in markers]
        def hold(why):
            for i in ids:held[i]=dict(context=sid,reason=why,previous=base['holds'][i]['reason'])
        if veto.intersection(c['markers']):hold('reference');continue
        parsed=parse(body,a,b,markers)
        if type(parsed) is str:hold(parsed);continue
        terms,effect,end,directive=parsed
        if any(a<=h['start']<end for h in p['headings']):hold('heading');continue
        whole=span(p,idx[k],body,a,end)
        proofs=[span(p,idx[k],body,start,stop) for start,stop in terms+[effect]]
        if not whole or not all(proofs):hold('position');continue
        if any(not x['proof']['allOptical'] for x in proofs[:-1]):hold('antecedent');continue
        # Recheck the operators themselves in the independent raster layer.
        cues=[span(p,idx[k],body,m['offset'],m['end']) for m in markers]
        if not all(x and x['proof']['allOptical'] for x in cues):hold('operator');continue
        modes=[m['mode'] for m in markers]
        alternative=modes[-1]=='alternative'
        additional[sid]=dict(unit=k,source=c['source'],context=c['sentence'],ids=ids,operators=modes,cues=cues,
            terms=proofs[:1] if alternative else proofs[:-1],otherwise=proofs[1] if alternative else None,
            consequence=proofs[-1],complete=whole,directive=directive,checks=sorted(set(t for m in markers for t in m['related'])))
    resolved=[i for v in additional.values() for i in v['ids']]
    require(len(set(resolved))==len(resolved) and set(resolved).isdisjoint(held) and set(resolved)|set(held)==set(base['holds']))
    return dict(format='predicate.1',inputs=[CLAIMS,REVIEW,LEXICON,CONDITIONS,IDENTITIES],
          revision=layout['revision'],authority='comparison',permissions=[],added=additional,held=held,overrides=overrides)

def evaluate(rule,facts):
    require(type(facts) is dict and all(type(k) is str and (v is None or type(v) is bool) for k,v in facts.items()))
    keys=[r['pin'] for r in rule['terms']]
    require(set(facts)==set(keys) and len(set(keys))==len(keys))
    values=[facts[k] for k in keys]
    if None in values:return 'pending',None
    a,*rest=rule['operators']
    if a=='termination':return ('expired' if values[0] else 'continuing'),None
    if a=='necessary':return ('other-requirements' if values[0] else 'excluded'),None
    if a=='exception' and values[0]:return 'exception',None
    if a=='positive' and not values[0]:
        return ('alternative',rule['otherwise']['pin']) if rule['otherwise'] else ('unwritten',None)
    if rest:
        if rest[0]=='exception' and values[1]:return 'exception',None
        if rest[0]=='termination' and values[1]:return 'expired',None
        if rest[0]=='positive' and not values[1]:return 'unwritten',None
    return ('reading-trigger',None) if rule['directive'] else ('inspect',rule['consequence']['pin'])

PREDICATES='91c5b3abc28e52f0c346c7cfcd04d7559823b3cbef1b143da5e6872037e48206'

def verified():
    return bound('predicates',PREDICATES)

class Interpreter:
    def __init__(self,role,revision,group):
        from atlas_conditions import Comparison
        self._data=verified()
        require(type(group) is int and role=='editor' and self._data['revision']==revision)
        self._base=Comparison(role,revision,group)
        self._group=group
        sites=graph()['records']['sites']
        self._selected={i:rule for i,rule in self._data['added'].items() if sites[rule['unit']]['group']==group}

    def offer(self,identifier):
        require(type(identifier) is str)
        if identifier in self._selected:
            r=self._selected[identifier]
            evidence=[p['pin'] for p in r['terms']]
            source=g.checksum(r)
        else:
            original=self._base.offer(identifier)
            evidence=[original['proposition']]
            source=original['receipt']
        return dict(identifier=identifier,terms=evidence,receipt=g.checksum([PREDICATES,self._group,identifier,source]))

    def decide(self,ticket,values):
        require(type(ticket) is dict and g.encode(ticket)==g.encode(self.offer(ticket.get('identifier'))))
        k=ticket['identifier']
        require(type(values) is dict and set(values)==set(ticket['terms']) and
                all(v is None or type(v) is bool for v in values.values()))
        if k in self._selected:
            action,result=evaluate(self._selected[k],values)
        else:
            value=values[ticket['terms'][0]]
            base=self._base.compare(self._base.offer(k),value)
            if k not in self._data['overrides'] or value is None or base['status']=='unresolved-reference':return base
            action,result=('further-requirements' if value else 'excluded'),None
        return dict(status=action,comparison=result,permissions=[])
