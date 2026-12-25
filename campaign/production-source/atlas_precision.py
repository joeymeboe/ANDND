"""Optical tie breakers. Recheck all exceptions, never promote a reading to an action."""
import re
from collections import Counter,defaultdict
from atlas import ATLAS,g,L,require,trusted,get,pin
from atlas_review3 import REVIEW,stored,lexicon,readings,FOLDER,seal,norm
from atlas_lexicon import iou
from atlas_ocr import engine,words
from visual_review import raster,poppler,fingerprint,corrected_box
from atlas_views import VISUAL
from PIL import ImageOps

def lexical_parts(page,tx,w,frames):
    # Allow separated lines. Do not bridge a missing or ambiguous glyph.
    if w[2] is None:return []
    cl,_,_,ct=page.get_bbox()
    ml,_,_,mt=page.get_mediabox()
    ranges=[]
    for j in range(w[2],w[3]+1):
        value=chr(L.raw.FPDFText_GetUnicode(tx,j))
        if not value.isascii() or not value.isalnum():continue
        left,bottom,right,top=tx.get_charbox(j)
        if not (cl<=left<right<=page.get_bbox()[2] and page.get_bbox()[1]<=bottom<top<=ct):return []
        if ranges and abs(top-ranges[-1][1])<6 and -3<=left-ranges[-1][2]<=13:
            p=ranges[-1]
            p[0]=min(p[0],left);p[1]=max(p[1],top);p[2]=max(p[2],right);p[3]=min(p[3],bottom)
        else:ranges.append([left,top,right,bottom])
    if len(ranges)<2:return []
    results=[]
    for left,top,right,bottom in ranges:
        pair=[]
        for image,dx,dy,scale in [(frames[0],cl,ct,3),(frames[1],ml,mt,4)]:
            b=[int((left-dx)*scale),int((dy-top)*scale),int((right-dx)*scale+1),int((dy-bottom)*scale+1)]
            if not (0<=b[0]<b[2]<=image.width and 0<=b[1]<b[3]<=image.height):return []
            patch=image.crop(b)
            lo,hi=patch.getextrema()
            if hi-lo<10:return []
            pair.append([b,fingerprint(patch)])
        results.append(pair)
    return results

def near(stream,box):
    return [[i,norm(w[5]),w[4]] for i,w in enumerate(stream) if iou(w,box)>=300 and norm(w[5])]

def optical_tag(proof,seq,target,sheet,frames,delta,api):
    """Read the printed tag without a dictionary of expected destinations."""
    i,j=proof['indices']
    word=seq[j-1]
    x,t,m,b=word[4]
    out={'source':proof['identity'],'position':j-1,'expected':pin(target)}
    whole=near(sheet['layers'][0]['words'],word[4])
    w4,h4=frames[1].size
    dx,dy=delta
    def scale(coord,d):return round((coord/3+d)*4)
    region=[max(0,scale(x-195,dx)),max(0,scale(t-8,dy)),min(w4,scale(m+168,dx)),min(h4,scale(b+8,dy))]
    im=frames[1].crop(region)
    translated=[scale(x,dx)-region[0],scale(t,dy)-region[1],
                scale(m,dx)-region[0],scale(b,dy)-region[1]]
    detail=words(*api,im,4,7)
    local=near(detail['words'],translated)
    # An ambiguous spelling or colliding target stays unresolved. A weak
    # OCR score or a different bounding box cannot be used to break a tie.
    def agrees(hits):
        return len(hits)==1 and hits[0][1]==target and hits[0][2]>=60
    return dict(**out,whole=whole,local=local,region=region,reading=detail,
                state='corroborated' if agrees(whole) and agrees(local) else 'withheld')

def compile_controls():
    units,layout,path=L.inputs()
    lex=lexicon(units,layout)
    scans=readings(units,layout)
    data=stored()
    prior=trusted('atlas',ATLAS)
    verify=trusted('visual-review',VISUAL)
    refs=[r for x in get('regions')['regions'] for r in x['references']]
    links=defaultdict(dict)
    for e,r in zip(prior['edges'],refs,strict=True):
        if e['reason']=='glyph':
            require(e['unit']==r['unit'] and e['offset']==r['offset'] and e['basis']=='layer')
            require(r['destination'] in units and r['key'] in units[r['destination']]['keys'])
            require(prior['targets']['location/'+r['key']]['unit']==r['destination'])
            links[e['unit']][e['id']]=r
    source={r['unit']:r for r in verify['glyphs']}
    needs=set(source)|set(links)|{k for k,p in data['pages'].items() if p['exceptions']}
    api=engine()
    pages={}
    try:
        with L.pdf.PdfDocument(path) as doc:
            for k in sorted(needs):
                u=units[k];record=data['pages'][k];seq=lex[k]['spans']
                page=doc[u['pdf']-1]
                tx=page.get_textpage()
                try:
                    images=(raster(page,3),poppler(path,u['pdf'],4))
                    require(fingerprint(images[0])==lex[k]['raster'])
                    cl,_,_,ct=page.get_bbox()
                    ml,_,_,mt=page.get_mediabox()
                    fixed=[]
                    for i,reason in record['exceptions']:
                        part=lexical_parts(page,tx,seq[i],images) if reason=='split' else []
                        fixed.append(dict(index=i,reason=reason,parts=part))
                    candidates=[]
                    for link in record['links']:
                        if link['id'] not in links[k]:continue
                        raw=links[k][link['id']]
                        require(link['proof'] and link['status']=='located')
                        got=optical_tag(link['proof'],seq,norm(raw['key']),scans[k],images,(cl-ml,mt-ct),api)
                        candidates.append(dict(id=link['id'],**got))
                    disputes=[]
                    if k in source:
                        old=source[k]
                        require(not old['approval'] and old['state']=='withheld')
                        box=old['observation']['original']
                        for n,image in enumerate(images):
                            region=corrected_box(page,box,3+n,media=n==1,size=image.size,plumber=True)
                            patch=image.crop(region)
                            ink=sum(patch.histogram()[:128])
                            disputes.append(dict(region=region,pin=fingerprint(patch),ink=ink,permission='withheld'))
                    pages[k]=dict(split=fixed,candidates=candidates,disputes=disputes)
                finally:tx.close();page.close()
    finally:api[0].TessBaseAPIDelete(api[1])
    return dict(input=REVIEW,authority='citation-only',permissions=[],pages=pages)

PRECISION='669b5d189cfbf6d3c0483ddc5071ad83aceb7b87bb61882c95abe610b6d66b8e'

def precision():
    g.src.ensure_private(FOLDER,True)
    file=FOLDER/'precision.json'
    g.src.ensure_private(file)
    require(g.digest(file)==PRECISION)
    return g.read(file)
