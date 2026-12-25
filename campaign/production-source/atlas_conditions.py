"""Condition and consequence attribution for the offline source editor only.

A fact is the *whole* antecedent at an exact citation. In particular the reader
cannot infer that both halves of a composite condition follow from one of them.
"""
from collections import defaultdict
import re
from atlas import g,require,ATLAS,trusted,L,pin
from atlas_clauses import CLAIMS,OPERATOR,INTERIOR
from atlas_positions import CLAUSES
from atlas_lexicon import lexicon,locate,LEXICON
from atlas_identities import IDENTITIES,graph
from atlas_review3 import stored,FOLDER

def span(record,words,text,a,b):
    while a<b and not text[a].isalnum():a+=1
    while b>a and not text[b-1].isalnum():b-=1
    if a==b:return None
    proof=locate(words,a,b)
    if not proof:return None
    first,last=proof['indices']
    if any(first<=i<last for i,_ in record['exceptions']):return None
    parts=words['spans'][first:last]
    # Reject gutter jumps, returning to the top of a second column, and
    # unexpected vertical whitespace. Coordinates are at three pixels/point.
    for p,q in zip(parts,parts[1:]):
        x,y=p[4],q[4]
        dy=y[1]-x[1]
        if not -25<=dy<=75 or (abs(dy)<12 and not -22<=y[0]-x[2]<=78):return None
    return dict(start=a,end=b,pin=pin(text[a:b]),proof=proof)

def boundaries(body,marker):
    a,b=marker['span'];start,end=marker['offset'],marker['end']
    t=body[a:b]
    if marker['mode'] not in OPERATOR:return None,'prior-context'
    if not (12<len(t)<=465 and t[0].isupper() and t.endswith('.')):return None,'sentence'
    if re.search(r'[\[\]{};\ufffd]|\b[A-Z]{4,}\b|[0-9]\.$|[?!:]|[“”"]',t):return None,'layout'
    if INTERIOR.search(body[a:start]) or INTERIOR.search(body[end:b]):return None,'nested'
    if re.search(r'\b(?:whether|even if|as if|what if|ask(?:s|ed)? if|know(?:s)? if|see if|determine if|tell if)\b',t,re.I):
        return None,'nonconditional'
    if start==a:
        comma=body.find(',',end,b)
        if comma<end+2:return None,'separator'
        # More than one comma can indicate an enumeration in the condition.
        # Only admit more when the subject after the first comma is explicit.
        if body.count(',',end,b)>1 and not re.match(
            r' (?:the |a |an |they |it |he |she |each |all |any |you |there |that |these |this )',body[comma+1:b],re.I):
            return None,'enumeration'
        gate,then=(end,comma),(comma+1,b-1)
    else:
        if ',' in body[end:b] or body[a:start].rstrip(' ,').count(','):return None,'separator'
        gate,then=(end,b-1),(a,start)
    for left,right in [gate,then]:
        part=body[left:right].strip(' ,')
        if len(part.split())<2 or part.count('(')!=part.count(')'):return None,'fragment'
    return (gate,then),None

def subject(text):
    for tag,pattern in [
        ('party',r'the (?:characters|party|adventurers|group)\b'),
        ('individual',r'(?:a|an|any|one|each) (?:character|creature|adventurer|player)\b'),
        ('anaphora',r'(?:he|she|they|it|them|that|this|the creature|the character)\b')]:
        if re.match(pattern,text,re.I):return tag
    return 'unspecified'

def build():
    units,layout,_=L.inputs()
    index=lexicon(units,layout)
    review=stored()
    graphdata=graph()
    atlas=trusted('atlas',ATLAS)
    original=trusted('atlas-clauses',CLAUSES)
    source=trusted('atlas-claims',CLAIMS)
    old={x['marker'] for x in original['branches']}
    require(layout['revision']==graphdata['revision']==source['revision']==original['revision']==atlas['revision'])
    ids={d['id']:d for d in graphdata['dependencies']}
    byunit=defaultdict(list)
    for m in source['markers']:byunit[m['unit']].append(m)
    rows={};holds={};bycontext=defaultdict(list);records={}
    for k,u in units.items():
        text=u['text']
        def prove(a,b):return span(review['pages'][k],index[k],text,a,b)
        for m in byunit[k]:
            a,b=m['span'];ident=m['id']
            require(m['sentence']==pin(text[a:b]))
            sid=g.checksum([u['pin'],a,b,m['sentence']])
            bycontext[sid].append(ident)
            info=dict(unit=k,source=u['pin'],start=a,end=b,sentence=m['sentence'])
            require(records.setdefault(sid,info)==info)
        for m in byunit[k]:
            if m['kind']!='condition':continue
            ident=m['id'];a,b=m['span']
            sid=g.checksum([u['pin'],a,b,m['sentence']])
            combined=bycontext[sid]
            def withhold(why):
                holds[ident]=dict(context=sid,reason=why,mode=m['mode'],earlier=ident in old)
            if sum(x['kind']=='condition' and x['id'] in combined for x in byunit[k])!=1:
                withhold('nested')
                continue
            require(m['location'])
            clause,reason=boundaries(text,m)
            if reason:
                withhold(reason)
                continue
            whole=prove(a,b)
            cause,effect=[prove(*part) for part in clause]
            if not whole or not cause or not effect:
                withhold('visual')
                continue
            part=text[cause['start']:cause['end']]
            qualifiers=[d['kind'] for d in byunit[k] if d['id'] in combined and d!=m]
            unlinked=[n for n in combined if n in ids and ids[n]['status']!='linked']
            sourceTerms=[x['id'] for x in atlas['rules'] if x['unit']==k and a<=x['offset']<b]
            require(m['related']==sourceTerms)
            # This cue is a grammatical role, never an assertion that a given
            # character or listener is actually eligible or present.
            rows[ident]=dict(context=sid,mode=m['mode'],cue=[m['offset'],m['end']],
                             cause=cause,effect=effect,whole=whole,subject=subject(part),
                             joins=len(re.findall(r'\b(?:and|or)\b',part,re.I)),
                             prior=ident in old,qualifiers=qualifiers,unlinked=unlinked,
                             checks=sourceTerms,authority='compare-only')
    for sid,v in records.items():v['markers']=bycontext[sid]
    require(len(rows)+len(holds)==1135 and old<=(rows.keys()|holds.keys()))
    return dict(format='conditions.1',authority='compare-only',permissions=[],revision=layout['revision'],
                inputs=[ATLAS,CLAIMS,CLAUSES,LEXICON,IDENTITIES],contexts=records,rows=rows,holds=holds)

CONDITIONS='216e08c0eed7a0cd0523d8f179543ff180e21916768802b5b461d70f9beaa0e9'

def checked():
    g.src.ensure_private(FOLDER,True)
    file=FOLDER/'conditions.json'
    g.src.ensure_private(file)
    require(g.digest(file)==CONDITIONS)
    return g.read(file)

class Comparison:
    """An editor may compare a complete proposition. No runtime facts are created."""
    def __init__(self,role,revision,group):
        data=checked()
        require(role=='editor' and revision==data['revision'])
        owners=graph()['records']['sites']
        require(type(group) is int and group in {s['group'] for s in owners.values()})
        self._data={}
        for k,r in data['rows'].items():
            c=data['contexts'][r['context']]
            if owners[c['unit']]['group']!=group:continue
            digest=g.checksum([CONDITIONS,group,k,c,r])
            self._data[k]=(r,digest)

    def offer(self,marker):
        require(type(marker) is str and marker in self._data)
        r,digest=self._data[marker]
        return dict(marker=marker,receipt=digest,proposition=r['cause']['pin'])

    def compare(self,ticket,value):
        require(type(ticket) is dict and ticket==self.offer(ticket.get('marker')))
        require(value is None or type(value) is bool)
        r,_=self._data[ticket['marker']]
        result=None
        if value is None:mode='pending'
        elif r['unlinked']:mode='unresolved-reference'
        elif r['mode']=='positive':mode='inspect' if value else 'no-inference'
        elif r['mode']=='exception':mode='exception' if value else 'inspect'
        elif r['mode']=='termination':mode='expiry' if value else 'continuation'
        elif r['mode']=='necessary':mode='further-requirements' if value else 'excluded'
        else:raise ValueError
        if mode=='inspect':result=r['effect']['pin']
        return dict(status=mode,comparison=result,permissions=[])
