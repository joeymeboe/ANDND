"""Inspect exact matches between held termination clauses and time markers.

The complete triggering assertion stays opaque. A later boundary alone
cannot grant a new use, license a follow-on clause or supply an actor.
"""
import re
import atlas_alternatives as A
import atlas_predicates as P
import outcome_time_review as T
from atlas import g, require, pin
from atlas_conditions import span
from atlas_ocr import FOLDER, seal
from atlas_rulebook import bound

INPUTS=[A.ALTERNATIVES,T.REVIEW,P.CLAIMS]
REPEAT=re.compile(r"Once [^,]+, (?:the|this) [^,]+ (?:can['’]t|cannot) be [^,]+ again")
DISPUTE=re.compile(r'[\[\]{};"“”:!?<>\ufffd·]|\b(?:if|unless|instead|otherwise|except|however)\b',re.I)


def build():
    register=A.verified()
    timing=P.trusted('outcome-time-review',T.REVIEW)
    source=P.trusted('atlas-claims',P.CLAIMS)
    held=P.verified()
    base=P.checked()
    units,layout,_=P.L.inputs()
    revision=layout['revision']
    for v in (register,timing,source,held,base):
        require(v['revision']==revision and not v.get('permissions'))
    require(register['authority']==timing['authority']=='comparison-only')
    require(set(register['owners'])==set(held['held']))
    pages=P.stored()['pages']
    index=P.lexicon(units,layout)
    marks={v['id']:v for v in source['markers']}
    aligned={}
    for tid,t in timing['rows'].items():
        if (t['kind'],t.get('relation')) not in (('anchor','until'),('amount','elapsed')):continue
        key=(t['unit'],t['proof']['start'])
        require(key not in aligned)
        aligned[key]=tid
    rows={}
    issues={}
    for i,owner in register['owners'].items():
        marker=marks[i]
        if marker['mode']!='termination' or not owner['disposition'].startswith('verify-'):continue
        k=marker['unit']
        x,y=marker['offset'],marker['end']
        if (k,x) not in aligned:continue
        tid=aligned[k,x]
        t=timing['rows'][tid]
        text=units[k]['text']
        first,last=marker['span']
        z=t['proof']['end']
        c=base['contexts'][owner['context']]
        require(c['unit']==k and c['source']==units[k]['pin'] and c['sentence']==marker['sentence']==pin(text[first:last]))
        require(c['start']==first and c['end']==last and text[x:y].casefold()=='until')
        require(t['proof']==span(pages[k],index[k],text,x,z))
        if c['markers']!=[i] or marker['related']:
            issues[i]='compound-scope'
            continue
        def prove(a,b):
            v=span(pages[k],index[k],text,a,b)
            return v if v and v['proof']['allOptical'] else None
        proof=prove(first,last)
        prior=prove(first,x)
        boundary=prove(x,z)
        if not all([proof,prior,boundary]) or any(first<=h['start']<last for h in pages[k]['headings']):
            issues[i]='alignment'
            continue
        before=text[first:x].rstrip()
        suffix=text[z:last]
        if not P.safe(before) or DISPUTE.search(text[first:last]) or suffix[-1:]!='.':
            issues[i]='qualifier'
            continue
        gate=tail=None
        statement=prior
        if t['kind']=='anchor' and t['next'] and suffix=='.' and REPEAT.fullmatch(before):
            cut=text.index(',',first,x)
            gate=prove(first,cut)
            statement=prove(cut+2,x)
            require(gate and statement)
            mode='repeat-limit'
        elif t['kind']=='anchor' and not t['next'] and suffix=='.' and before.startswith('Any '):
            mode='named-limit'
        elif ((t['kind']=='anchor' and t['next'] and before.startswith('No ') and suffix.startswith(', when '))
              or (t['kind']=='amount' and t['clock']=='second' and 'value' in t and
                  before.startswith('It ') and suffix.startswith(', at which '))):
            # Preserve the trailing dependency verbatim by proof only. Its
            # meaning and activation are deliberately not evaluated here.
            tail=prove(z+2,last)
            require(tail)
            mode='limit-only'
        else:
            issues[i]='scope'
            continue
        rows[i]=dict(group=owner['group'],unit=k,owner=g.checksum(owner),mode=mode,time=tid,
                     source=g.checksum(t),proof=proof,assertion=statement,gate=gate,tail=tail)
    require(len({v['time'] for v in rows.values()})==len(rows))
    require(set(rows).isdisjoint(register['pairs']) and set(rows).isdisjoint(register['qualifiers']))
    return dict(format='expiries.1',revision=revision,inputs=INPUTS,permissions=[],
                authority='comparison-only',rows=rows,issues=issues)


EXPIRIES='d2fbf2409f0b1906eea5e6ac6fbc784f6dc727d7b3e63be2710ddd5448464ecb'


def verified():
    return bound('expiries',EXPIRIES)


def publish():
    doc=build()
    require(g.checksum(doc)==EXPIRIES)
    return seal(FOLDER,'expiries.json',doc)


class Comparison:
    """One editor and source group. The caller supplies scoped observations."""
    def __init__(self,role,revision,group):
        doc=verified()
        require(role=='editor' and type(group) is int and 0<=group<25 and revision==doc['revision'])
        require(doc['inputs']==INPUTS and doc['permissions']==[])
        path=T.BASE/'outcome-time-review.json'
        time=P.trusted('outcome-time-review',T.REVIEW)
        self._clock=T.Comparisons(path.read_bytes(),revision)
        self._entries={}
        for i,v in doc['rows'].items():
            if v['group']!=group:continue
            row=time['rows'][v['time']]
            require(v['source']==g.checksum(row) and v['unit']==row['unit'])
            key=g.checksum([EXPIRIES,role,revision,group,i,v])
            self._entries[key]=(v,row)

    def offer(self,token):
        require(type(token) is str and token in self._entries)
        v,t=self._entries[token]
        domain='anchor' if t['kind']=='anchor' else 'second'
        occurrence=('next' if t['next'] else 'named') if domain=='anchor' else 'elapsed'
        return dict(token=token,premise=(v['gate'] or v['assertion'])['pin'],
                    boundary=g.checksum([token,v['source']]),domain=domain,occurrence=occurrence)

    def cases(self):
        return [self.offer(k) for k in self._entries]

    def decide(self,offer,active,observation):
        require(type(offer) is dict and offer==self.offer(offer.get('token')))
        require(active is None or type(active) is bool)
        v,t=self._entries[offer['token']]
        position=None
        if observation is not None:
            require(type(observation) is dict and observation.get('boundary')==offer['boundary'])
            key=(v['time'],t['region'],t['unit'])
            if t['kind']=='anchor':
                require(set(observation)=={'boundary','occurrence','position'})
                position=self._clock.contrast(*key,t['anchor'],observation['occurrence'],observation['position'])['position']
            else:
                require(set(observation)=={'boundary','seconds'})
                position=self._clock.compare(*key,'second',observation['seconds'])['position']
        if active is False:status='not-established'
        elif active is None or position is None:status='pending'
        else:status={-1:'before',0:'at-limit',1:'after'}[position]
        return dict(status=status,comparison=v['assertion']['pin'] if status=='before' else None,
                    tailHeld=bool(v['tail']),permissions=[])
