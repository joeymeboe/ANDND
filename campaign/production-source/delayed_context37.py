"""Compare cited clocks only. No in-world scheduling or inferred observation."""
from copy import deepcopy
import re
import atlas_timing as A
import atlas_review36 as R
from atlas import g,require,L,trusted,pin
from atlas_rulebook import bound
import atlas_predicates as P

NAME='delayed-context37'
DIGEST='985556c282fcbae319f8117ccbe2df3bc21ddccd53788e5120e9bd84a7f884da'
INPUTS=[A.PARENT,P.CLAIMS,P.REVIEW,P.LEXICON,R.EDITION]
TURN=re.compile(r" (?:[\w’'-]+ ){1,5}turns?\b",re.I)
SECTION=re.compile(r' (?:the|this) (?:section|chapter)\b',re.I)
def build():
    u,l,_=L.inputs();index=P.lexicon(u,l);pages=P.stored()['pages']
    old=A.source();claims=trusted('atlas-claims',P.CLAIMS);bundle=R.J.E.B.verified()
    require(all(d['revision']==l['revision'] and not d['permissions'] for d in (old,claims,bundle)))
    m0={m['id']:m for m in old['markers'] if m['kind']=='delayed'}
    times={r['id']:r for r in old['times']};owners={r['id']:(int(k),r)for k,b in bundle['groups'].items()for r in b['records']}
    rows={}
    for m in claims['markers']:
        if m['kind']!='delayed':continue
        k=m['unit'];s=u[k]['text'];i=m['id'];a=m['offset'];b=m['end'];x,y=m['span']
        original=m0.pop(i);entry=g.checksum(['cue-delayed',k,i]);group,owner=owners[entry]
        require(original['unit']==k and original['state']=='withheld' and original['binding'] is None)
        require(original['context']['digest']==m['sentence']==pin(s[x:y]) and original['evidence']['digest']==pin(s[a:b]))
        require(owner['source']==g.checksum([m,None]) and owner['role']=='story' and owner['state']=='withheld')
        cue=P.span(pages[k],index[k],s,a,b)
        require(cue and cue['proof']['allOptical'])
        term=s[a:b].casefold();period=None;proof=None;lane='unresolved';occurrence=None
        near=[times[t]for t in original['times']]
        require(len(near)<=1 and all(r['unit']==k and i in r['markers'] for r in near))
        if term.startswith('after '):
            r,=near;v=r['evidence'];amount=r['amount']
            require(v['start']==a and b<v['end']<=y and v['pin']==u[k]['pin'] and v['digest']==pin(s[a:v['end']]))
            require(amount['operator']=='after' and amount['clock'] in ('round','second') and type(amount['ticks']) is int and amount['ticks']>0)
            proof=P.span(pages[k],index[k],s,a,v['end'])
            require(proof and proof['proof']['allOptical'])
            period=amount;lane='elapsed'
        else:
            # A nearby "for" duration is not an offset from this cue.
            require(all(t['amount']['operator']=='for' and t['evidence']['start']>b for t in near))
            if term=='each time':
                p=s.find(',',b,y)
                if p>b and not re.search(r'[·\ufffd;:]',s[b:p]):
                    proof=P.span(pages[k],index[k],s,a,p)
                    if proof and proof['proof']['allOptical']:lane='recurrence'
            else:
                require(term in ('at the start of','at the end of'))
                section=SECTION.match(s,b,y);turn=TURN.match(s,b,y)
                if section or turn:
                    end=(section or turn).end()
                    proof=P.span(pages[k],index[k],s,a,end)
                    if proof and proof['proof']['allOptical']:
                        if section:lane='document'
                        else:
                            lane='turn-start' if 'start' in term else 'turn-end'
                            named=re.findall(r'\b(next|first|each)\b',s[b:end].lower())
                            require(len(named)<=1);occurrence=named[0] if named else 'named'
        rows[entry]=dict(group=group,unit=k,marker=g.checksum(m),context=g.checksum(original),cue=cue,
            lane=lane,occurrence=occurrence,proof=proof,period=period,nearby=[g.checksum(t)for t in near],
            checks=list(m['related']),activation=None,writer=None,audience=[],permissions=[])
    require(not m0 and len(rows)==39)
    return dict(format='delayed.review.1',revision=l['revision'],inputs=INPUTS,rows=rows,permissions=[],authority='comparison-only')

def verified():
    return bound(NAME,DIGEST)

class Editor:
    def __init__(self,revision):
        self._parent=R.Editor(revision);self._rev=revision
        self._data=verified()
        require(self._data['revision']==revision and self._data['inputs']==INPUTS and not self._data['permissions'])
    def bind(self,raw,role,group,head):
        require(role=='source' and type(head) is str and re.fullmatch('[0-9a-f]{64}',head))
        source=self._parent.restore(raw,role,group)
        available={r['token'] for r in source['issues'] if r['state']=='withheld' and r['owner']=='story'}
        rows={}
        for entry,row in self._data['rows'].items():
            if row['group']!=group:continue
            token=g.checksum([R.J.E.B.BUNDLE,self._rev,role,group,entry])
            require(token in available and not row['permissions'] and not row['activation'] and not row['writer'])
            if row['lane']=='unresolved':continue
            receipt=g.checksum([DIGEST,source['edition'],group,head,token,row])
            clock=row['period']['clock'] if row['period'] else row['lane']
            rows[receipt]=(dict(receipt=receipt,token=token,clock=clock,occurrence=row['occurrence'],permissions=[]),row)
        return Reader(rows)

class Reader:
    def __init__(self,rows):self._rows=rows
    def offers(self):return [deepcopy(t)for t,_ in self._rows.values()]
    def compare(self,ticket,clock,occurrence,observed):
        require(type(ticket) is dict and type(ticket.get('receipt')) is str and ticket['receipt'] in self._rows)
        t,row=self._rows[ticket['receipt']]
        require(g.encode(t)==g.encode(ticket) and clock==t['clock'] and occurrence==t['occurrence'])
        original=observed
        if clock=='document':
            require(observed is None);state='citation'
        elif observed is None:state='pending'
        elif clock=='recurrence':
            require(type(observed) is bool);state='observed' if observed else 'absent'
        else:
            require(type(observed) is int)
            if row['period']:
                require(0<=observed<2**53)
                observed-=row['period']['ticks']
            else:require(-1<=observed<=1)
            state='before' if observed<0 else 'after' if observed>0 else 'at'
        return dict(state=state,receipt=g.checksum([t,original,state]),writer=None,activation=None,permissions=[],audience=[])
