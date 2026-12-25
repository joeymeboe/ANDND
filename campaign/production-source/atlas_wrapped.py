"""Reconsider editor clauses across a *proved* discretionary line break.

The first PDF reader maps a split word to one box spanning almost an entire
column. Never relax the column check. Instead, require the two consecutive
boxes from a second parser, the original soft hyphen and individual raster
readings, then walk the resulting physical sequence again.
"""
from collections import defaultdict
from atlas import g,L,pin,require
from atlas_titles import FILES,cropboxes
from atlas_lexicon import locate,iou,norm
from atlas_ocr import readings,INVENTORY
from atlas_rulebook import bound
import atlas_addendum as D
import atlas_predicates as P

PARENTS=[D.ADDENDUM,P.PREDICATES,INVENTORY,*FILES.values()]
CROPS='fa784ad37c12d45179b127e22e9a2175103805585437ab9a4789914d59ae061f'

def join(token,rectangle,words):
    candidates=[]
    for n,((a,s),(b,t)) in enumerate(zip(words,words[1:])):
        if not s.endswith('\u00ad') or (s[:-1]+t).casefold()!=token.casefold():continue
        if min(len(norm(s)),len(norm(t)))<2 or a[0]-b[0]<75 or not 20<=b[1]-a[1]<=55:continue
        combined=[min(a[0],b[0]),min(a[1],b[1]),max(a[2],b[2]),max(a[3],b[3])]
        if iou(rectangle,combined)>=300:candidates.append((n,(a,s),(b,t)))
    return candidates[0] if len(candidates)==1 else None

def witness(layer,box,word):
    found=[(j,r) for j,r in enumerate(layer) if iou(r,box)>=300 and r[4]>=60]
    if len(found)!=1 or norm(found[0][1][5])!=norm(word):return None
    j,reading=found[0]
    return dict(n=j,cut=g.checksum(reading),box=reading[:4])

def orders(physical):
    for x,y in zip(physical,physical[1:]):
        dy=y[1]-x[1]
        if not -25<=dy<=75 or (abs(dy)<12 and not -22<=y[0]-x[2]<=78):return False
    return True

def span(page,index,body,a,b,repaired):
    while a<b and not body[a].isalnum():a+=1
    while b>a and not body[b-1].isalnum():b-=1
    if a==b:return None
    source=locate(index,a,b)
    if not source:return None
    first,last=source['indices']
    if any(first<=n<last for n,_ in page['exceptions']):return None
    parts=[];proof={};missing=[]
    for n in range(first,last):
        item=index['spans'][n]
        if n in repaired:
            evidence=repaired[n]
            parts.extend(q['box'] for q in evidence['witnesses'])
            proof[str(n)]=g.checksum(evidence)
        else:
            if item[5]!='optical':missing.append(n)
            parts.append(item[4])
    if not orders(parts):return None
    return dict(start=a,end=b,pin=pin(body[a:b]),proof=source,lines=proof,missing=missing)

def original():
    data=D.verified()
    priors={r['entry']:(int(n),r) for n,rr in data['groups'].items() for r in rr if r['reading']=='unresolved'}
    claims=P.trusted('atlas-claims',P.CLAIMS)
    require(claims['revision']==data['revision'])
    marks={m['id']:m for m in claims['markers']}
    base=P.checked();outstanding=P.verified()['held']
    pending=defaultdict(list)
    for i,q in outstanding.items():
        m=marks[i]
        key=g.checksum(['cue-condition',m['unit'],i])
        if key in priors and q['reason'] in ('position','antecedent','operator'):
            pending[q['context']].append((m,key,*priors[key]))
    for token,items in pending.items():
        rows=sorted(items,key=lambda e:e[0]['offset'])
        c=base['contexts'][token]
        require({m['id'] for m,*_ in rows}==set(c['markers'])&base['holds'].keys())
        group,=set(r[2] for r in rows)
        yield token,c,group,rows

def build():
    units,layout,path=L.inputs()
    words=P.lexicon(units,layout);pages=P.stored()['pages'];scans=readings(units,layout)
    read=cropboxes(path)
    rev=layout['revision']
    extra=bound('wrapped-crops',CROPS)
    require(D.verified()['revision']==extra['revision']==rev and not extra['permissions'] and extra['inputs']==PARENTS)
    coverage=set()
    closed={};held={};unlinked={v['id'] for v in P.graph()['dependencies'] if v['status']!='linked'}
    for key,c,group,rows in original():
        k=c['unit'];u=units[k];body=u['text'];a,b=c['start'],c['end']
        require(c['sentence']==pin(body[a:b]) and not unlinked.intersection(c['markers']))
        query=[m for m,*_ in rows]
        terms,effect,end,directive=P.parse(body,a,b,query)
        require(not any(a<=h['start']<end for h in pages[k]['headings']))
        prior={entry:g.checksum(record) for _,entry,_,record in rows}
        def stop(reason):
            held[key]=dict(group=group,prior=prior,reason=reason)
        line=locate(words[k],a,end-1)
        if not line:
            stop('position');continue
        r,s=line['indices']
        layer=scans[k]['layers'][0]['words']
        fixed={}
        for n in range(r,s):
            i,j,_,_,box,status,_=words[k]['spans'][n]
            if status!='glyph':continue
            match=find(read(u['pdf']),box,body[i:j])
            if not match:continue
            pos=match[0];seen=[]
            for xy,t in match[1:]:
                observation=witness(layer,xy,t)
                token=g.checksum([k,xy,t])
                if token in extra['results']:
                    proof=extra['results'][token]
                    require(proof['unit']==k and proof['source']==u['pin'] and observation is None
                            and not any(iou(v,xy)>=300 and v[4]>=60 for v in layer))
                    observation=proof['observed']
                    coverage.add(token)
                seen.append(observation)
            if not all(seen) or len({w['n'] for w in seen})!=len(seen):continue
            fixed[n]=dict(index=pos,parts=g.checksum(match),witnesses=seen)
        def prove(start,stop):
            return span(pages[k],words[k],body,start,stop,fixed)
        whole=prove(a,end)
        proofs=[prove(*q) for q in terms]
        result=prove(*effect)
        cues=[prove(m['offset'],m['end']) for m in query]
        if not whole or not result or not all(proofs+cues):
            stop('position');continue
        if any(z['missing'] for z in proofs+cues):
            stop('optical');continue
        operators=[m['mode'] for m in query]
        alternate=operators[-1]=='alternative'
        require(fixed)
        closed[key]=dict(group=group,prior=prior,unit=k,source=u['pin'],complete=whole,operators=operators,cues=cues,
            terms=proofs[:1] if alternate else proofs,otherwise=proofs[1] if alternate else None,
            consequence=result,directive=directive,repairs={str(i):q for i,q in fixed.items()})
    require(coverage==extra['results'].keys())
    return dict(format='editor-lines.1',revision=rev,inputs=[*PARENTS,CROPS],authority='comparison-only',
                permissions=[],rows=closed,held=held)

def find(boxes,rect,token):
    match=join(token,rect,boxes) if rect[3]-rect[1]>42 else None
    if not match:
        hits=[(n,(p,s)) for n,(p,s) in enumerate(boxes) if iou(rect,p)>=300]
        if len(hits)!=1 or token.casefold()!=hits[0][1][1].casefold():return None
        match=hits[0]
    return match

def addresses():
    """Select only missing, unopposed optical words at disputed clauses."""
    units,layout,path=L.inputs()
    records=P.lexicon(units,layout);read=cropboxes(path)
    scans=readings(units,layout)
    queries=defaultdict(dict)
    for key,c,group,rows in original():
        k=c['unit'];u=units[k];body=u['text'];a,b=c['start'],c['end']
        markers=[m for m,*_ in rows]
        terms,_,end,_=P.parse(body,a,b,markers)
        ranges=terms+[(m['offset'],m['end']) for m in markers]
        proof=locate(records[k],a,end-1)
        if not proof:continue
        layer=scans[k]['layers'][0]['words']
        for n in range(*proof['indices']):
            i,j,_,_,rect,status,_=records[k]['spans'][n]
            if status!='glyph' or (rect[3]-rect[1]<=42 and not any(x<j and i<y for x,y in ranges)):continue
            parts=find(read(u['pdf']),rect,body[i:j])
            if not parts:continue
            for box,s in parts[1:]:
                if any(iou(r,box)>=300 and r[4]>=60 for r in layer):continue
                queries[k][g.checksum([k,box,s])]=(box,s)
    return queries

def rescan():
    from atlas_ocr import engine,words
    from visual_review import raster
    from PIL import ImageOps
    u,l,path=L.inputs()
    requests=addresses()
    api,handle=engine()
    results={}
    try:
        with L.pdf.PdfDocument(path) as source:
            for k,boxes in requests.items():
                page=source[u[k]['pdf']-1]
                try:image=raster(page,6)
                finally:page.close()
                for token,(xy,s) in boxes.items():
                    crop=ImageOps.expand(image.crop(tuple(t*2 for t in xy)),border=18,fill=255)
                    layer=words(api,handle,crop,6,7)
                    offered=layer['words']
                    marker=None
                    if len(offered)==1 and offered[0][4]>=60 and norm(offered[0][5])==norm(s):
                        w,=offered
                        box=[xy[i%2]+round((v-18)/2) for i,v in enumerate(w[:4])]
                        if iou(box,xy)>=300:
                            marker=dict(n=token,box=box,cut=g.checksum(w))
                    results[token]=dict(observed=marker,proof=g.checksum(layer),unit=k,source=u[k]['pin'])
    finally:api.TessBaseAPIDelete(handle)
    return dict(revision=l['revision'],inputs=PARENTS,permissions=[],authority='comparison-only',results=results)

WRAPPED='8ceccc16ac253ca522d38e8327101e775c1707f3bce996f6c5098d53f8fa236e'
def verified():
    return bound('wrapped',WRAPPED)

class Reader:
    """For one exact original view and its unresolved addendum at a time."""
    def __init__(self,revision):
        self._data=verified()
        require(self._data['revision']==revision and self._data['inputs']==[*PARENTS,CROPS]
                and self._data['permissions']==[])
        self._prior=D.Supplement(revision)
        self.revision=revision

    def bind(self,role,group,base,changes):
        parent=self._prior.inspect(base,changes,role,group)
        scope=[D.B.BUNDLE,self.revision,role,group]
        unresolved={r['token']:r for r in parent['changes'] if r['reading']=='unresolved'}
        entries={}
        if role in ('story','source'):
            for i,r in self._data['rows'].items():
                if r['group']!=group:continue
                tokens=[g.checksum([*scope,k]) for k in sorted(r['prior'])]
                require(set(tokens)<=unresolved.keys())
                comparison=g.checksum([WRAPPED,scope,i,r,[unresolved[t] for t in tokens]])
                terms=[g.checksum([comparison,v['pin']]) for v in r['terms']]
                entries[comparison]=(dict(entries=tokens,comparison=comparison,terms=terms,
                    authority='comparison-only',permissions=[]),r)
        return Edition(entries)

class Edition:
    def __init__(self,entries):
        self._entries=entries
    def offers(self):
        from copy import deepcopy
        return [deepcopy(e) for e,_ in self._entries.values()]
    def decide(self,offer,values):
        require(type(offer) is dict and type(offer.get('comparison')) is str and offer['comparison'] in self._entries)
        expected,rule=self._entries[offer['comparison']]
        require(g.encode(expected)==g.encode(offer) and type(values) is dict
                and set(values)==set(expected['terms']) and all(v is None or type(v) is bool for v in values.values()))
        facts={p['pin']:values[t] for p,t in zip(rule['terms'],expected['terms'],strict=True)}
        status,comparison=P.evaluate(rule,facts)
        return dict(status=status,comparison=None if comparison is None else g.checksum([expected,comparison]),permissions=[])
