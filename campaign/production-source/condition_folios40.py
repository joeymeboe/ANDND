"""Exact, independently rendered readings in a new private register.
Never replace a damaged transcription or confer a writer or a clock.
"""
from collections import defaultdict
import re
from atlas import L, g, require
from atlas_rulebook import bound
import source_lines40 as S
import save_lines40 as Z

R=S.R
P=S.P
NAME='condition-folios40'
REVIEW='74f782f1d842f9ba4f7f8ea571050f442a5dadf1531133f31bd5f9e209c1f9d9'
INPUTS=[S.EDITION,REVIEW,R.E.DIGEST,R.O.DIGEST,Z.V.outcomes.SPECIAL,
        P.CLAIMS,P.LEXICON,P.REVIEW,Z.X.ENGINE,Z.X.MODEL,Z.X.LEPT,Z.X.INVENTORY]

def lines(words,a,b,*,minimum=75):
    """One continuous column. No intervening header, skipped token or column jump."""
    run=words[a:b]
    require(len(run)==b-a and min(t[4] for t in run)>=minimum)
    require(max(t[2]for t in run)-min(t[0]for t in run)<=700)
    first=a
    for i in range(a+1,b):
        dx=words[i][0]-words[i-1][2]
        dy=words[i][1]-words[i-1][1]
        if abs(dy)<=17:
            require(-6<=dx<=30)
        else:
            require(20<=dy<=50 and dx<0)
            yield first,i
            first=i
    yield first,b

def interpret(mode,run,cues):
    z=[t[5] for t in run]
    def span(a,b):
        require(0<=a<b<=len(run))
        return dict(range=[a,b],pin=g.checksum(run[a:b]))
    if mode=='modifier':
        require(cues==[1] and len(z)==4 and z[:2]==['this','otherwise']
                and re.fullmatch('[a-z]+',z[2]) and re.fullmatch('[a-z]+[,.]?',z[3]))
        return dict(terms=[],phrase=span(0,4),scope=None)
    require(z[-1].endswith('.') and not any(v.endswith(('.','!','?',':',';')) for v in z[:-1]))
    if mode=='elapsed-or-stop':
        require(cues==[6,10] and z[3:7]==['for','1','hour,','until']
                and z[8:12]==['dies,','or','until','he'])
        return dict(terms=[span(7,9),span(11,len(z))],period=span(3,6),
                    seconds=int(z[4])*3600,scope=span(0,3))
    require(z[0]=='If')
    comma,=[i for i,v in enumerate(z)if v.endswith(',')]
    if mode=='guard-and-stop':
        require(z[comma]=='instead,' and cues==[0,20] and z[20]=='until')
        return dict(terms=[span(1,comma+1),span(21,len(z))],scope=span(comma+1,20))
    require(cues==[0])
    parts=[i for i in range(1,comma) if z[i] in ('and','while','but','or','unless','until','if')]
    if mode=='if':
        require(not parts)
        terms=[span(1,comma+1)]
    else:
        k,=parts
        require(mode=='both' and z[k] in ('but','and') or mode=='while' and z[k]=='while')
        # Preserve the whole verb phrase, including any negation.
        terms=[span(1,k),span(k+1,comma+1)]
    return dict(terms=terms,scope=span(comma+1,len(z)))

def build():
    u,l,path=L.inputs()
    selection=bound('folio-review40',REVIEW)
    rev=l['revision']
    require(selection['edition']==S.EDITION and selection['revision']==rev
            and selection['authority']=='source-only' and not selection['permissions'])
    previous=S.current(rev)['groups']
    index=P.lexicon(u,l)
    contexts=P.checked()['contexts']
    original=R.O.verified()['rows']
    marks={m['id']:m for m in P.trusted('atlas-claims',P.CLAIMS)['markers']}
    outcomes={x['id']for r in Z.V.outcomes.verified()['records'] for x in r['held']}
    partial=R.E.verified()['rows']
    scans=Z.X.readings(u,l)
    pages=defaultdict(list)
    for sid,decision in selection['records'].items():
        pages[contexts[sid]['unit']].append((sid,decision))
    rows={}
    api=Z.X.engine()
    try:
        with L.pdf.PdfDocument(path)as doc:
            for k,requests in pages.items():
                q=u[k]
                w=scans[k]['layers'][0]['words']
                page=doc[q['pdf']-1]
                try:
                    require(page.get_rotation()==0)
                    cl,_,_,ct=page.get_bbox()
                    ml,_,_,mt=page.get_mediabox()
                    renders=[(Z.raster(page,5),5,0,0),(Z.poppler(path,q['pdf'],4),4,cl-ml,mt-ct)]
                finally:page.close()
                for sid,d in requests:
                    c=contexts[sid]
                    row=original[sid]
                    a,b=d['run']
                    require(d['parent']==g.checksum([c,row]) and d['reading']==g.checksum(w[a:b]))
                    ms=sorted((marks[i] for i in c['markers']),key=lambda m:m['offset'])
                    keys=[g.checksum(['cue-condition',k,m['id']]) for m in ms]
                    require(set(keys)==set(row['markers']) and not any(m['related'] for m in ms))
                    group=row['group']
                    sources=[previous[str(group)]['issues'][i] for i in keys]
                    require(all(x['need']['reason'] in ('continuous-run','visible-words') and
                            not x['permissions'] and not x['comparison'] for x in sources))
                    anchors=[]
                    for m in ms:
                        require(m['kind']=='condition' and m['unit']==k)
                        ix,=[v[6] for v in index[k]['spans'] if v[0]==m['offset'] and v[5]=='optical']
                        require(a<=ix<b and w[ix][5]==q['text'][m['offset']:m['end']])
                        anchors.append(ix-a)
                    mode=d['mode']
                    formula=interpret(mode,w[a:b],anchors)
                    touched=[r for r in partial.values() if set(keys)&set(r['markers'])]
                    if touched:
                        prior,=touched
                        require(not prior['complete'] and set(prior['markers'])==set(keys) and prior['unit']==k)
                        require({'predicate-only':'while','named-expiries':'elapsed-or-stop',
                                 'expiry-only':'guard-and-stop'}[prior['mode']]==mode)
                    if mode!='modifier':
                        require(w[a-1][5].endswith('.') or 50<=w[a][1]-w[a-1][1]<=65)
                        require(not any(t in ('If','unless','until','otherwise')and i not in anchors
                                        for i,t in enumerate(v[5]for v in w[a:b])))
                    receipts=[]
                    for start,end in lines(w,a,b):
                        line=w[start:end]
                        # An isolated short word needs its typeset neighbors to
                        # distinguish the letters. Only count its own rectangle.
                        x,y=start,end
                        if len(line)==1:
                            while x>0 and abs(w[x-1][1]-w[x][1])<=17 and -4<=w[x][0]-w[x-1][2]<=30:x-=1
                            while y<len(w)and abs(w[y-1][1]-w[y][1])<=17 and -4<=w[y][0]-w[y-1][2]<=30:y+=1
                        proof=[Z.compare_line(api,line,w[x:y],*params) for params in renders]
                        require(max(h['confidence'] for h in proof)>=80 and min(h['confidence'] for h in proof)>=65)
                        receipts.append(dict(bounds=[start,end],checks=proof))
                    rows[sid]=dict(unit=k,group=group,mode=mode,run=[a,b],anchors=anchors,reading=d['reading'],
                        previous=[g.checksum(s) for s in sources],partial=g.checksum(touched),markers=keys,
                        outcome=sum(m['id']in outcomes for m in ms),formula=formula,lines=receipts,
                        permissions=[],effect=None)
                for img,*_ in renders:img.close()
    finally:api[0].TessBaseAPIDelete(api[1])
    return dict(format='condition-folios.1',revision=rev,inputs=INPUTS,rows=rows,authority='source-only',permissions=[])

DIGEST='e5656f2d520838cf80766a549880b26c0cc13e364373725a3ae7f6495a3a20fd'

EDITION=g.checksum([S.EDITION,DIGEST])

def verified(revision):
    data=bound(NAME,DIGEST)
    require(data['revision']==revision and data['inputs']==INPUTS and data['authority']=='source-only'
            and not data['permissions'])
    return data

def current(revision):
    base=S.current(revision)
    base.update(format='source-register.4',inputs=[S.EDITION,DIGEST])
    for group in base['groups'].values():group['edition']=EDITION
    for sid,r in verified(revision)['rows'].items():
        group=base['groups'][str(r['group'])]
        entries=[group['issues'][i]for i in r['markers']]
        require(r['previous']==[g.checksum(e)for e in entries] and not r['permissions'] and r['effect'] is None)
        for e in entries:
            require(e['state']=='withheld' and e['need'] and not e['comparison'] and not e['permissions'])
            e.update(edition=DIGEST,originalHold=e['need'],need=None,comparison=g.checksum([EDITION,sid,r,e['token']]))
            counts=group['counts']
            counts['supplemented']+=1
            counts['heldConditions']-=1
            counts['without']-=1
            if e.get('partial'):
                e['earlierPartial']=e.pop('partial')
                counts['partial']-=1
    return base

def status(mode,facts,seconds=None,limit=None):
    require(all(t is None or type(t)is bool for t in facts))
    if mode=='elapsed-or-stop':
        require(seconds is None or type(seconds)is int and 0<=seconds<2**53)
        flags=[*facts,None if seconds is None else seconds>=limit]
        return 'stop-reference' if any(flags) else 'pending' if None in flags else 'continuation-reference'
    require(seconds is None)
    if mode=='modifier':return 'description-only'
    if mode=='guard-and-stop':
        active,expired=facts
        if active is not True:return 'unwritten' if active is False else 'pending'
        return 'stop-reference' if expired is True else 'pending' if expired is None else 'continuation-reference'
    require(mode in ('if','both','while'))
    return 'unwritten' if False in facts else 'pending' if None in facts else 'inspect'

class Comparison(R.Bound):
    def __init__(self,tickets,head,view,special):
        super().__init__(tickets,head,view)
        self._special=special
    def compare(self,head,ticket,facts,seconds=None):
        require(type(head)is str and self._head==head and type(ticket)is dict and type(ticket.get('proof'))is str)
        key=ticket['proof']
        if key not in self._special:
            require(seconds is None)
            return super().compare(head,ticket,facts)
        offer=self._data[key]
        require(g.encode(ticket)==g.encode(offer) and type(facts)is dict and set(facts)==set(offer['terms']))
        values=[facts[t]for t in offer['terms']]
        answer=status(offer['mode'],values,seconds,self._special[key])
        return dict(status=[answer],receipt=g.checksum([offer,values,seconds,answer]),activation=None,
                    priority=None,ending=None,writer=None,effect=None,eligibility=None,audience=[],permissions=[])

class Reader:
    def __init__(self,revision):
        self._prior=S.Reader(revision)
        self._view=current(revision)
        self._rows=verified(revision)['rows']
    def bind(self,raw,role,group,head):
        old=self._prior.bind(raw,role,group,head)
        view=self._view['groups'][str(group)]
        tickets={}
        special={}
        for ticket in old.offers():
            key=g.checksum([EDITION,ticket])
            tickets[key]=dict(ticket,proof=key,terms=[g.checksum([key,t])for t in ticket['terms']])
        for sid,r in self._rows.items():
            if r['group']!=group:continue
            entries=[view['issues'][m]for m in r['markers']]
            formula=r['formula']
            key=g.checksum([EDITION,head,role,group,sid,r,entries])
            tickets[key]=dict(proof=key,terms=[g.checksum([key,i,t])for i,t in enumerate(formula['terms'])],
                              entries=[e['token']for e in entries],mode=r['mode'],permissions=[])
            special[key]=formula.get('seconds')
        return Comparison(tickets,head,view,special)

