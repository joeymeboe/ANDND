"""Independent reply to the map owner's six open source consultations.

Read only heading images. Retain disagreement on ambiguous or unlocated
keys. This does not establish scale, floor, distance, landmark or passage.
"""
from collections import defaultdict
import re
from PIL import ImageOps
from atlas import L,g,require,pin
from atlas_rulebook import bound
from atlas_lexicon import iou
from visual_review import poppler,raster
import atlas_ocr as O
import atlas_titles as T
import seam_review as S

CONTROLS='700975afc5ed704ec2c24556c8bab1b521cb9cfddf7934c3af4a2a2e42f1e820'
EARLIER='30d43caa8173dfde10acebcb183fe25497ef4d52a848197e36b900ac4481576b'
PARENTS=[CONTROLS,EARLIER,T.TITLES,T.panels.CITATIONS,O.INVENTORY,O.MODEL,O.ENGINE,O.LEPT]
def inputs():
    latest=S.pinned(S.ROOT/'controls32.json',CONTROLS)
    original=S.pinned(S.ROOT/'supplement32.json',EARLIER)
    h,p,s=T.panels.inputs()
    require(latest['permissions']==original['permissions']==[] and len(latest['holds'])==33)
    pending={f:r for f,r in latest['holds'].items() if 'source' in r['owner']}
    require(len(pending)==6)
    for f,r in pending.items():
        require(not r['permissions'] and f in original['queue'])
        for tag,v in r['review'].items():
            require(v==original['retained'][tag] and tag in p['frames'][f]['keys'])
    return pending,h,p,s

def clean(word):
    return word.strip().rstrip('.:').casefold()

def candidate(layer,tag):
    # A page containing two plausible title lines cannot pass.
    possible=[w for w in layer if w[4]>=60 and w[3]-w[1]>31 and
        len(clean(w[5]))==len(tag) and clean(w[5]).endswith(tag[1:].casefold())]
    if len(possible)!=1:return
    w,=possible
    if any(0<=w[0]-q[2]<58 and abs(q[3]-w[3])<12 for q in layer):return
    after=[q for q in layer if q[0]>w[2] and q[0]-w[2]<50 and abs(q[3]-w[3])<12]
    if len(after)!=1 or after[0][4]<60 or len(clean(after[0][5]))<3:return
    return w,after[0]

def crop_pair(image,left,right,dx,dy):
    for block,rect in [('key',left),('title',right),
                       ('pair',[left[0],min(left[1],right[1]),right[2],max(left[3],right[3])])]:
        for gap in (1,4):
            area=[round(5*(n/3+(dx if p%2==0 else dy)+(-gap if p<2 else gap))) for p,n in enumerate(rect[:4])]
            require(0<=area[0]<area[2]<=image.width and 0<=area[1]<area[3]<=image.height)
            crop=ImageOps.expand(image.crop(area),border=22,fill=255)
            for mode in (7,13):
                for variant,im in enumerate([ImageOps.autocontrast(crop),crop]):
                    yield block,area,mode,variant,im

def proof(page,path,number,api,handle,cue,tag):
    left,right=cue
    expected=tag.casefold();title=clean(right[5])
    cl,_,_,ct=page.get_bbox();ml,_,_,mt=page.get_mediabox()
    conflict=set();results={}
    def rival(label):
        if label!=expected and re.fullmatch(r'[a-z]+\d+[a-z]?',label):conflict.add(pin(label))
    rival(clean(left[5]))
    for tool in ('pdfium','poppler'):
        foreign=tool=='poppler'
        image=poppler(path,number,5) if foreign else raster(page,5)
        dx,dy=(cl-ml,mt-ct) if foreign else (0,0)
        evidence={}
        try:
            for block,area,mode,variant,im in crop_pair(image,left,right,dx,dy):
                scan=O.words(api,handle,im,5,mode)
                stream=scan['words']
                if len(stream)!=(2 if block=='pair' else 1):continue
                for side,w in zip((['key','title'] if block=='pair' else [block]),stream,strict=True):
                    if w[4]<60:continue
                    original=left if side=='key' else right
                    xy=[round(3*((area[i%2]+v-22)/5-(dy if i%2 else dx))) for i,v in enumerate(w[:4])]
                    if iou(xy,original)<350:continue
                    label=clean(w[5])
                    if side=='key':rival(label)
                    if label!=(expected if side=='key' else title):continue
                    if side in evidence and evidence[side]['score']>=w[4]:continue
                    evidence[side]=dict(block=block,bounds=area,mode=mode,variant=variant,score=w[4],
                                        token=pin(label),cut=g.checksum(scan),box=xy)
        finally:image.close()
        results[tool]=evidence
    return dict(cue=g.checksum(cue),conflict=sorted(conflict),renders=results)

def build():
    pending,register,p,s=inputs()
    earlier=T.verified();old=T.panels.verified();units,layout,path=L.inputs()
    require(layout['revision']==s['revision']==old['revision']==earlier['revision'])
    sheets=O.readings(units,layout);requests=defaultdict(list)
    for frame,r in pending.items():
        for tag in r['review']:requests[tag].append(frame)
    rows={};holds={};samples={}
    api,handle=O.engine()
    try:
        with L.pdf.PdfDocument(path) as doc:
            for tag,frames in requests.items():
                record=s['holds'][tag];ident=record['identity'];source=earlier['held'][ident]
                base=old['held'][ident];k=record['unit'];u=units[k];owner=register['owners'][ident]
                require(source['prior']==g.checksum(base) and base['source']==g.checksum(record))
                require(owner['scope']==record['scope'] and owner['key']==tag and set(frames)==set(owner['frames']))
                require(u['pin']==record['source'] and not owner['permissions'])
                if len(frames)!=1:
                    holds[ident]='multiple-frames';continue
                require(source['reason']=='missing' and len(base['observations'])>0)
                require(not any(q['evidence'] and not q['match'] for q in base['observations']))
                # The raster criterion is separate from text extraction.
                # Prohibit substituting a second real label in the same region.
                colliding=[name for name,v in (s['holds']|s['approved']).items() if
                           name[1:]==tag[1:] and s['scopes'][v['scope']]['region']==u['section']]
                if colliding!=[tag]:holds[ident]='same-suffix';continue
                pair=candidate(sheets[k]['layers'][0]['words'],tag)
                if pair is None:holds[ident]='ambiguous-line';continue
                page=doc[u['pdf']-1]
                try:sample=proof(page,path,u['pdf'],api,handle,pair,tag)
                finally:page.close()
                samples[ident]=sample
                if sample['conflict']:
                    holds[ident]='alternate-code';continue
                if any(set(z)!= {'key','title'} for z in sample['renders'].values()):
                    holds[ident]='insufficient-readings';continue
                frame,=frames
                rows[ident]=dict(scope=record['scope'],source=base['source'],frame=frame,plate=p['frames'][frame]['plate'],
                                 previous=g.checksum(source),sample=g.checksum(sample))
    finally:api.TessBaseAPIDelete(handle)
    return dict(format='supplemental-titles.1',inputs=PARENTS,revision=layout['revision'],permissions=[],
                authority='citation-only',requests={f:g.checksum(r) for f,r in pending.items()},
                rows=rows,held=holds,samples=samples)

TITLES='5495fdcb55ab9c347c4d9e8d5d59fa55c586a5d015e8aefee6fabe8207e04cd1'
def verified():
    return bound('control-titles',TITLES)

class Reviewer:
    def __init__(self,revision):
        data=verified()
        require(data['revision']==revision and not data['permissions'] and data['inputs']==PARENTS)
        self._citations=data['rows']

    def locate(self,role,scope,key):
        require(type(role) is str and role=='map-citations' and type(key) is str and key in self._citations)
        row=self._citations[key]
        require(type(scope) is str and scope==row['scope'])
        return dict(frame=row['frame'],figure=row['plate'],source=row['source'],
                    receipt=g.checksum([TITLES,key,row]),status='citation-only',permissions=[])

def followup():
    """Apply the same measured criterion to the remaining single-frame titles."""
    _,owners,p,s=inputs()
    accepted=verified()
    earlier=T.verified();prior=T.panels.verified()
    units,layout,path=L.inputs();sheets=O.readings(units,layout)
    require(earlier['revision']==accepted['revision']==layout['revision']==s['revision'])
    rows={};retained={};samples={}
    api,handle=O.engine()
    try:
        with L.pdf.PdfDocument(path) as doc:
            for ident,reason in earlier['held'].items():
                if ident in accepted['rows']:continue
                if reason['reason']!='missing':
                    retained[ident]=reason['reason'];continue
                owner=owners['owners'][ident];tag=owner['key'];base=prior['held'][ident]
                rec=s['holds'][tag];k=rec['unit'];u=units[k]
                require(rec['identity']==ident and base['source']==g.checksum(rec) and base['observations']
                        and base['owner']==g.checksum(owner) and not owner['permissions'])
                require(all(q['match'] or not q['evidence'] for q in base['observations']))
                frame,=owner['frames']
                require({o['frame'] for o in p['references'][tag]['observations']}=={frame})
                peers=[name for name,v in (s['holds']|s['approved']).items() if
                    name[1:]==tag[1:] and s['scopes'][v['scope']]['region']==u['section']]
                pair=candidate(sheets[k]['layers'][0]['words'],tag)
                if peers!=[tag] or not pair:
                    retained[ident]='ambiguous-line';continue
                page=doc[u['pdf']-1]
                try:sample=proof(page,path,u['pdf'],api,handle,pair,tag)
                finally:page.close()
                samples[ident]=sample
                if sample['conflict']:
                    retained[ident]='alternate-code';continue
                if any(set(z)!={'key','title'} for z in sample['renders'].values()):
                    retained[ident]='insufficient-readings';continue
                rows[ident]=dict(scope=rec['scope'],source=base['source'],frame=frame,plate=p['frames'][frame]['plate'],
                                 previous=g.checksum(reason),sample=g.checksum(sample))
    finally:api.TessBaseAPIDelete(handle)
    require(len(retained)+len(rows)==58 and not rows.keys()&retained.keys())
    return dict(format='remaining-titles.1',inputs=[*PARENTS,TITLES],revision=layout['revision'],permissions=[],
                authority='citation-only',rows=rows,held=retained,samples=samples)

REMAINING='dd9aeea2d78dbcb62a45088f05ee467682a2f26887062afb6120eda16c0a8560'
def further():
    return bound('remaining-titles',REMAINING)

class FurtherReviewer(Reviewer):
    def __init__(self,revision):
        data=further()
        require(data['revision']==revision and not data['permissions'] and data['inputs']==[*PARENTS,TITLES])
        self._citations=data['rows']

    def locate(self,role,scope,key):
        result=super().locate(role,scope,key)
        result['receipt']=g.checksum([REMAINING,key,self._citations[key]])
        return result

def measures():
    """Bind an explicit square to its own title. Exclude object dimensions."""
    import atlas_predicates as P
    _,h,p,s=inputs()
    base=verified();more=further()
    units,layout,path=L.inputs()
    require(layout['revision']==base['revision']==more['revision']==s['revision'])
    index=P.lexicon(units,layout);sheets=O.readings(units,layout)
    lines=P.stored()['pages']
    read=T.cropboxes(path)
    records={};held={}
    names={word:i*5 for i,word in enumerate(('zero','five','ten','fifteen','twenty','twenty-five',
        'thirty','thirty-five','forty','forty-five','fifty','fifty-five','sixty')) if i}
    pattern=re.compile(r'\b([a-z]+(?:-[a-z]+)?|\d+)-foot-(square|wide|long|diameter)\s+([a-z]+)',re.I)
    structures={'room','area','chamber','floor','building','hall','space','corridor','passage','plaza','cell','tower','platform'}
    for ident,claim in (base['rows']|more['rows']).items():
        tag=h['owners'][ident]['key'];k=s['holds'][tag]['unit'];u=units[k]
        stream=sheets[k]['layers'][0]['words']
        w,z=candidate(stream,tag)
        page=lines[k];titles=page['headings'];words=index[k]['spans']
        hits=[n for n,v in enumerate(titles) if v['proof'] and
            iou(w,words[v['proof']['indices'][0]][4])>=300 and
            iou(z,words[v['proof']['indices'][0]+1][4])>=300]
        if len(hits)!=1:
            held[ident]='line';continue
        n,=hits
        text=u['text'];a=titles[n]['end'];b=titles[n+1]['start'] if n+1<len(titles) else len(text)
        matches=list(pattern.finditer(text,a,b))
        if len(matches)!=1:
            held[ident]='no-unique-span';continue
        match,=matches
        amount,shape,subject=[v.casefold() for v in match.groups()]
        if shape!='square' or subject not in structures:
            held[ident]='not-room-square';continue
        lead=text[max(a,text.rfind('.',a,match.start())+1):match.start()]
        if re.search(r'\b(?:roughly|about|nearly|approximately|at least|up to|almost|if|unless)\b',lead,re.I):
            held[ident]='qualified';continue
        value=int(amount) if amount.isdigit() else names.get(amount)
        run=P.span(page,index[k],text,*match.span())
        if not value or not run or not run['proof']['allOptical']:
            held[ident]='unresolved';continue
        printed=read(u['pdf']);first,last=run['proof']['indices'];support=[]
        for v in words[first:last]:
            surface=text[v[0]:v[1]].rstrip('.,:;').casefold()
            exact=[(j,g.checksum([xy,t])) for j,(xy,t) in enumerate(printed)
                   if iou(v[4],xy)>=300 and t.rstrip('.,:;').casefold()==surface]
            if len(exact)!=1:break
            support.append(list(exact[0]))
        if len(support)!=last-first or any(y[0]!=x[0]+1 for x,y in zip(support,support[1:])):
            held[ident]='reading-order';continue
        records[ident]=dict(marker=g.checksum(titles[n]),proof=run,reference=g.checksum(claim),support=support,
              scope=claim['scope'],frame=claim['frame'],feet=value,shape='square',permissions=[])
    return dict(format='title-measures.1',revision=layout['revision'],inputs=[TITLES,REMAINING,P.LEXICON,P.REVIEW],
                rows=records,held=held,authority='citation-only',permissions=[])

MEASURES='1b3db4381043d82afc9617381a535e056721fce20221540f148a202df6efe1c4'
def dimensions():
    return bound('control-measures',MEASURES)

class Measurements:
    def __init__(self,revision):
        data=dimensions()
        require(revision==data['revision'] and not data['permissions'] and data['inputs'][:2]==[TITLES,REMAINING])
        self._titles=Reviewer(revision)
        self._extra=FurtherReviewer(revision)
        self._rows=data['rows']
    def cite(self,role,scope,key,ticket):
        require(type(key) is str and key in self._rows and type(ticket) is dict)
        reader=self._titles if key in self._titles._citations else self._extra
        require(g.encode(ticket)==g.encode(reader.locate(role,scope,key)))
        row=self._rows[key]
        require(row['scope']==scope and g.checksum(reader._citations[key])==row['reference'])
        return dict(receipt=g.checksum([MEASURES,row,ticket]),shape=row['shape'],feet=row['feet'],
                    frame=row['frame'],status='citation-only',permissions=[])
