"""Locate every lexical unit on its source raster. Approval here is limited to citation."""
from collections import defaultdict, Counter
from hashlib import sha256
from math import floor, ceil
import re
from bisect import bisect_left
from atlas import L, g, pin, require, get, trusted, ATLAS
from atlas_ocr import readings, INVENTORY, FOLDER, seal
from visual_review import raster,fingerprint
from atlas_views import POSITIONS, VISUAL

WORD=re.compile(r"\S+")
def norm(s):
    return L.clean(s)[0]

def current(text):
    return [(m.start(),m.end(),norm(m[0])) for m in WORD.finditer(text) if norm(m[0])]

def pixels(page,text,indices):
    # Source coordinates are PDF points. Round outwards only after
    # subtracting the CropBox origin. Do not force a second column into a word.
    left,_,_,top=page.get_bbox()
    x0=y0=100000
    x1=y1=-100000
    for i in indices:
        l,b,r,t=text.get_charbox(i)
        x0=min(x0,l);x1=max(x1,r)
        y0=min(y0,b);y1=max(y1,t)
    return [floor((x0-left)*3),floor((top-y1)*3),ceil((x1-left)*3),ceil((top-y0)*3)]

def iou(a,b):
    w=max(0,min(a[2],b[2])-max(a[0],b[0]))
    h=max(0,min(a[3],b[3])-max(a[1],b[1]))
    union=(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-w*h
    return (w*h*1000)//union if union>0 else 0

def point_match(box,index,stream,target):
    # Spatial evidence is required even if the same word occurs repeatedly.
    support=[(iou(box,stream[i]),i) for i in index.get(target,())]
    viable=[i for overlap,i in support if overlap>=300 and stream[i][4]>=60]
    if len(viable)!=1:return None
    return viable[0]

def image_pairs(page,sheet):
    a,b,c=sheet['layers']
    cl,_,_,ct=page.get_bbox()
    ml,_,_,mt=page.get_mediabox()
    # Project the independent MediaBox image back onto CropBox coordinates.
    dx,dy=3*(ml-cl),3*(ct-mt)
    foreign=[[round(x*.75+(dx if i%2==0 else dy)) for i,x in enumerate(w[:4])]+w[4:] for w in c['words']]
    index=defaultdict(list)
    for i,v in enumerate(foreign):
        if len(norm(v[5]))>=2:index[norm(v[5])].append(i)
    matched=defaultdict(list)
    for n,group in enumerate((a,b)):
        for j,w in enumerate(group['words']):
            if w[4]<60:continue
            i=point_match(w,index,foreign,norm(w[5]))
            if i is not None:matched[i].append([n,j])
    return [[i,s] for i,s in sorted(matched.items()) if len({t for t,_ in s})==len(s)]

def page_index(page,u,meta,sheet):
    frame=sheet['layers'][0]
    image=raster(page,3)
    require(fingerprint(image)==frame['pixels'] and list(image.size)==frame['size'])
    inventory=dict(unit=u['id'],source=u['pin'],raster=frame['pixels'],dimensions=frame['size'],
                   authority='citation-only',permissions=[],spans=[])
    if not u['text']:
        inventory.update(pairs=image_pairs(page,sheet),artwork='visual-review-required')
        return inventory
    stream=frame['words']
    index=defaultdict(list)
    for i,word in enumerate(stream):index[norm(word[5])].append(i)
    tx=page.get_textpage()
    try:
        bounded=tx.get_text_bounded()
        require(pin(bounded)==meta['comparison'])
        glyphs=''.join(chr(L.raw.FPDFText_GetUnicode(tx,i)) for i in range(tx.count_chars()))
        locate=L.correspondence(u['text'],bounded,glyphs,meta['disagreements'])
        for start,end,folded in current(u['text']):
            ids=locate(start,end)
            status='disagreement'
            box=other=None
            if ids:
                require(''.join(glyphs[i].lower() for i in ids)==folded)
                box=pixels(page,tx,ids)
                x,y,r,b=box
                if not (0<=x<r<=image.width and 0<=y<b<=image.height):
                    status='outside'
                elif b-y>105 or r-x>840:status='split'
                else:
                    low,high=image.crop(box).getextrema()
                    if high-low<10:status='contrast'
                    else:
                        other=point_match(box,index,stream,folded)
                        status='optical' if other is not None else 'glyph'
            inventory['spans'].append([start,end,ids[0] if ids else None,ids[-1] if ids else None,box,status,other])
    finally:tx.close()
    return inventory

def locate(record,start,end):
    """Never grant a citation across a disputed, unlocated or out-of-range token."""
    spans=record['spans']
    require(type(start) is int and type(end) is int and 0<=start<end)
    i=bisect_left(spans,start+1,key=lambda w:w[1])
    j=bisect_left(spans,end,key=lambda w:w[0])
    section=spans[i:j]
    if not section or any(w[5] not in ('glyph','optical') for w in section):return None
    if start<section[0][0] or end>section[-1][1]:return None
    return dict(span=[start,end],indices=[i,j],allOptical=all(w[5]=='optical' for w in section),
                matches=sum(w[5]=='optical' for w in section),identity=g.checksum(section))

def build():
    units,layout,path=L.inputs()
    ocr=readings(units,layout)
    geometry=trusted('atlas-positions',POSITIONS)
    visual=trusted('visual-review',VISUAL)
    require(visual['revision']==layout['revision']==geometry['revision'])
    out=FOLDER/'words'
    out.mkdir(mode=0o700,exist_ok=True)
    g.src.ensure_private(out,True)
    data={}
    totals=Counter()
    with L.pdf.PdfDocument(path) as doc:
        for meta in layout['units']:
            k=meta['unit'];u=units[k]
            page=doc[u['pdf']-1]
            try:record=page_index(page,u,meta,ocr[k])
            finally:page.close()
            totals.update(x[5] for x in record['spans'])
            totals['pairs']+=len(record.get('pairs',[]))
            totals['words']+=len(record['spans'])
            data[k]=seal(out,k+'.json',record)
    manifest=dict(revision=layout['revision'],purpose='citations',permissions=[],pages=data,
                  inputs=[INVENTORY,POSITIONS,VISUAL])
    return seal(out,'inventory.json',manifest),dict(totals)

LEXICON='5dc82445a982e1c39a9dbced43917f7f8abe06de2d280de8fc117a3e2737be6b'

def lexicon(units,layout):
    folder=FOLDER/'words'
    for directory in (FOLDER,folder):g.src.ensure_private(directory,True)
    manifest=folder/'inventory.json'
    g.src.ensure_private(manifest)
    require(g.digest(manifest)==LEXICON)
    data=g.read(manifest)
    require(data['revision']==layout['revision'] and set(data['pages'])==set(units))
    out={}
    for k,u in units.items():
        file=folder/(k+'.json')
        g.src.ensure_private(file)
        require(g.digest(file)==data['pages'][k] and u['status']=='review-only')
        s=g.read(file)
        require(s['source']==u['pin'] and s['unit']==k and s['authority']=='citation-only' and not s['permissions'])
        out[k]=s
    return out
