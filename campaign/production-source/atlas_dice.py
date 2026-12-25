"""Private additive comparison of damaged die tokens in an existing save form.

The source span, signature, glyphs and coordinates always refer to the original
text. A separate optical signature binds the spelling used by the selector.
Neither an arithmetic mean nor a fragment can manufacture a die expression.
"""
from math import ceil,floor
import re

import atlas_effects as E
import atlas_ocr as O
from atlas import L,g,pin,require,trusted
from visual_review import corrected_box,compare

BASE='bb863ec52d5550b8a7d60a0e827e8939758f7fe97e0cdea4edd8f9ab530e4919'
# Candidate detection alone does not permit a substitution.
POSSIBLE=re.compile(r', taking ([1-9]\d?) (\([^()\s]{2,8}\)) ([a-z]+) damage on a failed save, or half as much damage on a successful one\.(?= |$)')
TOKEN=re.compile(r'\(([1-9]\d?)d(4|6|8|10|12|20)\)')
FLOOR=80

def verify(original,offset,first,second):
    m=POSSIBLE.fullmatch(original,offset)
    require(m and m[3] in E.TYPES and not E.select(original,offset))
    require(not TOKEN.fullmatch(m[2]))
    require(first and len(first)==len(second) and all(min(a[4],b[4])>=FLOOR and
            a[5]==b[5] and not any(c.isspace() for c in a[5]) for a,b in zip(first,second)))
    literal=' '.join(a[5] for a in first)
    left,right=m.span(2)
    die=literal[left:right]
    require(literal==original[:left]+die+original[right:] and len(literal)==len(original))
    require(TOKEN.fullmatch(die) and sum(w[5]==die for w in first)==1)
    require(all(a==b or a.isascii() and a.isalpha() and b.isdigit()
                for a,b in zip(m[2],die,strict=True)))
    payload=E.select(literal,offset)
    require(payload and payload['end']==len(original))
    return literal,payload

def optical(page,lines,frame,image,api,handle):
    l,b,r,t=page.get_bbox()
    ml,mb,mr,mt=page.get_mediabox()
    words=frame['words']
    proof=[]
    original=[]
    checked=[]
    used=set()
    for line in lines:
        x,y,right,bottom=corrected_box(page,line,3,size=frame['size'])
        indices=sorted([i for i,(a,b,c,d,*_) in enumerate(words)
                    if x-5<=(a+c)/2<=right+5 and y-1<=(b+d)/2<=bottom+1],key=lambda i:words[i][0])
        require(indices and used.isdisjoint(indices))
        used.update(indices)
        w=[words[i] for i in indices]
        box=[floor(4*(min(q[0] for q in w)/3+l-ml-1.75)),floor(4*(min(q[1] for q in w)/3+mt-t-1.25)),
             ceil(4*(max(q[2] for q in w)/3+l-ml+1.75)),ceil(4*(max(q[3] for q in w)/3+mt-t+1.25))]
        require(0<=box[0]<box[2]<=image.width and 0<=box[1]<box[3]<=image.height)
        crop=O.words(api,handle,image.crop(box),4,7)
        require(not crop.get('discarded') and [v[5] for v in w]==[v[5] for v in crop['words']])
        proof.append(dict(indices=indices,bounds=box,pixels=crop['pixels'],
                          primary=[v[4] for v in w],secondary=[v[4] for v in crop['words']]))
        original.extend(w)
        checked.extend(crop['words'])
    return original,checked,proof

def build():
    units,layout,path=L.inputs()
    base=trusted('atlas-effects',BASE)
    require(base==E.build() and not base['permissions'] and base['authority']=='rehearsal-only')
    sources={z['id']:z for z in trusted('atlas',E.ATLAS)['rules']}
    checks={z['id']:z for z in trusted('regions-v2',E.REGIONS)['tests']}
    citations=trusted('atlas-audit',E.AUDIT)['citations']
    meta={q['unit']:q for q in layout['units']}
    frames=O.readings(units,layout)
    recovered=[];held=[];links=[]
    api,h=O.engine()
    try:
        with L.pdf.PdfDocument(path) as doc:
            for key in base['held']:
                r=sources[key]
                k=r['unit'];u=units[k]
                a,b=r['offset'],r['end']
                c=checks[key]
                require(c['unit']==k and c['record']==r['record'] and c['checks']==r['checks'])
                match=POSSIBLE.match(u['text'],b)
                if not match or match[3] not in E.TYPES or TOKEN.fullmatch(match[2]):
                    held.append(key)
                    continue
                require(len(c['checks'])==1 and c['checks'][0]['kind']=='save' and r['scope'] in ('flag','audience'))
                stop=match.end()
                raw=u['text'][a:stop]
                page=doc[u['pdf']-1]
                text=page.get_textpage()
                image=O.poppler(path,u['pdf'],4)
                try:
                    bounded=text.get_text_bounded()
                    require(pin(bounded)==meta[k]['comparison'])
                    glyphs=''.join(chr(L.raw.FPDFText_GetUnicode(text,i)) for i in range(text.count_chars()))
                    mapped=L.correspondence(u['text'],bounded,glyphs,meta[k]['disagreements'])(a,stop)
                    require(mapped and L.clean(raw)[0]==''.join(glyphs[i].lower() for i in mapped))
                    lines=L.boxes(page,text,mapped)
                    require(1<=len(lines)<=10 and all(-3<=q[1]-v[1]<=22 and abs(q[0]-v[0])<226
                            for v,q in zip(lines,lines[1:])))
                    photos=compare(page,path,u['pdf'],lines,plumber=False)
                    require(all(item['supported'] for item in photos))
                    frame=frames[k]['layers'][0]
                    require(O.fingerprint(O.raster(page,3))==frame['pixels'])
                    first,second,proof=optical(page,lines,frame,image,api,h)
                    literal,payload=verify(raw,b-a,first,second)
                    payload['end']+=a
                    require(payload['end']==stop)
                    recovered.append(dict(decision=key,record=r['record'],unit=k,source=u['pin'],
                        position=citations[key],span=[a,stop],signature=pin(raw),
                        glyphs=mapped,proof=photos,payload=payload))
                    links.append(dict(decision=key,span=list(match.span(2)),original=pin(match[2]),
                        comparison=pin(literal),lines=proof))
                finally:
                    image.close();text.close();page.close()
    finally:api.TessBaseAPIDelete(h)
    return {**base,'cases':base['cases']+recovered,'held':held,
        'provenance':dict(base=BASE,inventory=O.INVENTORY,engine=O.ENGINE,language=O.MODEL,
                          primary='pdfium-3',secondary='poppler-4',segmentation=7,
                          minimum=FLOOR,records=links)}
