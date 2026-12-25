"""Reinspect disputed words with independent bounds and a fresh line crop.
Only readings of the same letters can be considered by the source editor.
"""
from collections import defaultdict
from math import floor,ceil
import actor_links35 as A
import atlas_ocr as X
import atlas_wrapped as K
import optical_review37 as O
from atlas import g,L,require,pin
from atlas_rulebook import bound
from roster import fold
P=O.W.P
NAME='word-review38'
INPUTS=[O.BALANCE,O.DIGEST,A.PROFILE,A.A.VARIANTS,P.CLAIMS,P.LEXICON,P.REVIEW,K.INVENTORY,
        X.ENGINE,X.MODEL,X.LEPT,*K.FILES.values()]

def candidates():
    clauses=O.verified();contexts=P.checked()['contexts'];actors=A.verified()
    _,_,titles,links,_=A.inputs()
    requests=defaultdict(dict)
    for sid,r in clauses['rows'].items():
        if r['status']!='word-evidence':continue
        c=contexts[sid]
        requests[r['unit']][sid]=dict(kind='sentence',start=c['start'],end=c['end'],basis=g.checksum([c,r]))
    for k,batch in links.items():
        for x,mid,prior in batch:
            if mid not in actors['held'] or x['pattern']=='short':continue
            sel=x;parent=None
            if x['pattern']=='nested':
                sel,parent,v=next((q,i,y)for q,i,y in batch if i!=mid and q['start']<=x['start'] and q['end']>=x['end'])
                require(sum(i!=mid and q['start']<=x['start'] and q['end']>=x['end']for q,i,y in batch)==1)
            owner,=sel['candidates']
            requests[k][mid]=dict(kind=x['pattern'],start=sel['start'],end=sel['end']+(2 if sel['pattern']=='possessive' else 0),
                   basis=g.checksum([x,prior,sel,actors['held'][mid],titles[owner]]),parent=parent,owner=owner)
    return requests

def align(parts,boxes,s):
    out=[]
    for q in parts:
        if q[5] not in ('optical','glyph'):return
        b=q[4];word=s[q[0]:q[1]].replace('’',"'")
        hits=[(i,t)for i,(r,t)in enumerate(boxes) if K.iou(r,b)>=100 and
              abs(r[0]-b[0])<=14 and abs(r[2]-b[2])<=14 and r[1]<=b[1]+6 and r[3]>=b[3]-6]
        if len(hits)!=1:return
        j,t=hits[0]
        if t.replace('’',"'")!=word or (out and j!=out[-1]+1):return
        out.append(j)
    return out

def crop(api,image,offset,q,body,old):
    box=q[4];expected=body[q[0]:q[1]].replace('’',"'")
    if q[5]=='optical':
        word=old[q[6]]
        if word[4]<60 or word[5].replace('’',"'")!=expected:return 'optical-form'
        return dict(old=g.checksum(word))
    if any(K.iou(box,w)>=300 and w[4]>=60 and K.norm(w[5])!=K.norm(expected) for w in old):
        return 'disagreement'
    if not image:return 'needs-crop'
    a,b,c,d=[(x/3+offset[i%2])*4 for i,x in enumerate(box)]
    rect=[max(0,floor(a)-105),max(0,floor(b)-8),min(image.width,ceil(c)+105),min(image.height,ceil(d)+8)]
    patch=image.crop(rect)
    results=X.words(*api,patch,4,7)
    if results.get('discarded'):return 'cropped-glyph'
    inner=[round(v)-rect[n%2]for n,v in enumerate([a,b,c,d])]
    hits=[w for w in results['words']if K.iou(w,inner)>=300]
    if len(hits)!=1 or hits[0][4]<75 or hits[0][5].replace('’',"'")!=expected:return 'line-reading'
    return dict(bounds=rect,proof=g.checksum(results),text=pin(expected),observed=hits[0],pixels=X.fingerprint(patch))

def build():
    u,l,path=L.inputs();idx=P.lexicon(u,l);pages=P.stored()['pages'];old=X.readings(u,l)
    read=K.cropboxes(path);inputs=candidates();api=X.engine()
    rows={}
    try:
        with L.pdf.PdfDocument(path) as pdf:
            for k,cases in inputs.items():
                text=u[k]['text'];n=u[k]['pdf'];boxes=read(n);page=pdf[n-1]
                try:
                    cl,_,_,ct=page.get_bbox();ml,_,_,mt=page.get_mediabox()
                    require(page.get_rotation()==0)
                finally:page.close()
                image=None;cache={}
                for sid,r in cases.items():
                    a,b=r['start'],r['end']
                    rows[sid]=entry=dict(request=r,unit=k,source=u[k]['pin'],status='position',permissions=[])
                    proof=P.span(pages[k],idx[k],text,a,b)
                    if not proof:continue
                    left,right=proof['proof']['indices'];parts=idx[k]['spans'][left:right]
                    token=text[a:b].replace('’',"'")
                    if r['kind']!='sentence' and text[parts[0][0]:parts[-1][1]].strip('“”[]().,:;!?').replace('’',"'")!=token:
                        entry['status']='substring';continue
                    seq=align(parts,boxes,text)
                    if not seq:entry['status']='alignment';continue
                    evidence={}
                    for j in range(left,right):
                        q=idx[k]['spans'][j]
                        if q[5]=='optical' and r['kind']=='sentence':continue
                        if j not in cache:
                            def inspect():return crop(api,image,(cl-ml,mt-ct),q,text,old[k]['layers'][0]['words'])
                            result=inspect()
                            if result=='needs-crop':
                                image=X.poppler(path,n,4);result=inspect()
                            cache[j]=result
                        if type(cache[j]) is str:entry['status']=cache[j];break
                        evidence[str(j)]=cache[j]
                    else:
                        entry.update(status='corroborated',proof=proof,sequence=g.checksum([boxes[i]for i in seq]),
                                     evidence=evidence,content=pin(token))
    finally:api[0].TessBaseAPIDelete(api[1])
    return dict(format='local-word-review.1',revision=l['revision'],inputs=INPUTS,rows=rows,
                permissions=[],authority='source-only')

DIGEST='4ae7a7d0f1bafe1038866bc3c32f836842f7ba9641e147024aa0efab4054d58c'
def verified():
    v=bound(NAME,DIGEST)
    require(v['inputs']==INPUTS and not v['permissions'])
    return v

CASES='db969e9903b154588820bb93def570cc0ae68dcfc4e04b2e35288340daa0e462'
def reviewed():
    return bound('word-cases38',CASES)

class Supplement:
    """Only the source role receives comparisons. The original issue ledger is immutable."""
    def __init__(self,revision):
        self._parent=O.R.Editor(revision);self._balance=O.balance(revision)
        self._actors=A.verified();d=reviewed();source=verified();self._data=d
        require(d['revision']==revision==source['revision']==self._actors['revision'] and not d['permissions'])
        require(d['inputs'][:2]==[DIGEST,O.BALANCE] and d['inputs'][3:]==[A.PROFILE,A.A.PIN])
        for kind in ('rows','actors'):
            for key,v in d[kind].items():
                r=source['rows'][key]
                require(r['status']=='corroborated' and v['anchor']==g.checksum(r) and not v['permissions'])
                if kind=='actors':
                    require(self._actors['held'][key]['prior']==v['prior'] and v['placement'] is None)
                    require(v['scope']==r['request']['kind'] and v['unit']==r['unit'] and v['owner']==r['request']['owner'])

    def actor(self,role,mention,unit,owner):
        require(role=='editor' and type(mention) is str and mention in self._data['actors'])
        r=self._data['actors'][mention]
        require(unit==r['unit'] and owner==r['owner'] and r['parent'] is None)
        return dict(receipt=g.checksum([CASES,role,mention,r]),attribution=r['scope']=='possessive',
                    placement=None,speaker=None,permissions=[])

    def bind(self,raw,role,group):
        require(type(group) is int and role=='source')
        current=self._parent.restore(raw,role,group)
        sheet=self._balance['groups'][str(group)]
        require(sheet['parent']==g.checksum(current) and sheet['address'][2:]==[role,group])
        tickets={};ledger=sheet['issues'];seen=set()
        for sid,r in self._data['rows'].items():
            if r['group']!=group:continue
            prior=r['prior'];companion=None
            if prior:
                item=ledger[prior['key']]
                require(item['receipt']==prior['receipt'] and [x['reading'] for x in item['earlier']]==['qualification'])
                companion=item['token']
            entries=[ledger[k]for k in r['entries']]
            require(all(v['kind']=='cue-condition' and v['need']['reason']=='visible-words'
                    and v['state']=='withheld' and not v['permissions'] for v in entries))
            require(seen.isdisjoint(r['entries']));seen.update(r['entries'])
            proof=g.checksum([CASES,O.BALANCE,sheet['parent'],role,group,sid,r,entries,companion])
            tickets[proof]=dict(proof=proof,mode=r['mode'],entries=[x['token']for x in entries],companion=companion,
                terms=[g.checksum([proof,i,p['pin']])for i,p in enumerate(r['terms'])],permissions=[])
        # Reuse the exact three-valued comparison and replay guards. An extra
        # reading cannot remove a prior hold or assign the clause to a speaker.
        return O.Cases(tickets,dict(parent=O.BALANCE,group=group,permissions=[]))

    def pending(self):
        marked={v for r in self._data['rows'].values()for v in r['entries']}
        report={}
        for group,d in self._balance['groups'].items():
            report[group]={k:r['need']for k,r in d['issues'].items()if r['need'] and k not in marked}
        return dict(conditions=report,actors={k:r for k,r in self._actors['held'].items()
                    if k not in self._data['actors']},permissions=[])
