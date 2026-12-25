"""Supplemental local evidence only. Neither a transcript nor a release grant."""
from hashlib import sha256
from io import BytesIO
from math import floor,ceil
from PIL import Image,ImageOps
from pypdf import PdfReader
from pypdf.generic import ContentStream

from atlas import L,g,pin,require,trusted
from atlas_views import VISUAL
from atlas_lexicon import norm,lexicon,iou,LEXICON
from atlas_ocr import readings,FOLDER,seal,engine,words,INVENTORY,MODEL,ENGINE,LEPT
from visual_review import fingerprint

NAME='connection-image-native.json'
NATIVE='e8ad68cacff3d26950d9bd70c90de7d8f0ea754859fe44e55af42008b42a6c2a'


def capture(page,review):
    # A source image painted earlier can be hidden by the next opaque
    # image. Recognize only the final layer and limit every comparison to
    # the visible CropBox. Never recognize an underlying or off-page patch.
    stream=ContentStream(page.get_contents(),page.pdf).operations
    require([op for _,op in stream]==[b'q',b'cm',b'Do',b'Q']*2)
    for offset,verified in zip([0,4],review['images'],strict=True):
        transform=[float(x) for x in stream[offset+1][0]]
        width,skew,rotation,height,_,_=transform
        require(width>0 and height>0 and rotation==skew==0)
        obj=page['/Resources']['/XObject'].get_object()[stream[offset+2][0][0]].get_object()
        require(obj['/Subtype']=='/Image' and obj['/BitsPerComponent']==8 and
                not any(k in obj for k in ('/Mask','/SMask','/ImageMask','/Decode')))
        raw=obj.get_data()
        require(sha256(raw).hexdigest()==verified['pin'])
    native=Image.open(BytesIO(raw))
    require(native.format=='JPEG' and native.mode=='RGB' and list(native.size)==verified['dimensions'])
    left,bottom,right,top=map(float,page.cropbox)
    w,_,_,h,x,y=transform
    crop=[max(0,ceil((left-x)*native.width/w)),max(0,ceil((y+h-top)*native.height/h)),
          min(native.width,floor((right-x)*native.width/w)),min(native.height,floor((y+h-bottom)*native.height/h))]
    require(0<=crop[0]<crop[2]<=native.width and 0<=crop[1]<crop[3]<=native.height)
    photo=native.crop(crop).convert('L')
    return dict(layer=verified['pin'],source=review['source'],transform=transform,
                size=list(native.size),crop=crop),photo


def project(record,box,bounds,scale):
    w,_,_,h,x,y=record['transform']
    left,_,_,top=bounds
    rw,rh=record['size']
    x0,y0=record['crop'][:2]
    return [round(scale*(x-left+(x0+n)*w/rw if j%2==0 else top-y-h+(y0+n)*h/rh))
            for j,n in enumerate(box[:4])]


def agreement(frame,word,box):
    # A collision with any other word in the same box is a refusal, even
    # when one of the contenders would have matched the desired spelling.
    hits=[i for i,t in enumerate(frame['words']) if iou(t,box)>=300 and norm(t[5])]
    if len(hits)!=1:
        return None
    target=frame['words'][hits[0]]
    return hits[0] if norm(target[5])==word and target[4]>=60 and iou(target,box)>=500 else None


def corroborate(sample,native,frames,crop,media,previous):
    old={(2,i) for i,_ in previous}
    old.update(tuple(x) for _,pair in previous for x in pair)
    found=[]
    seen=set()
    for n,word in enumerate(native['words']):
        token=norm(word[5])
        if word[4]<60 or len(token)<2:
            continue
        matches=[]
        for layer,frame in enumerate(frames):
            rect=project(sample,word,media if layer==2 else crop,frame['scale'])
            if not all(0<=rect[j]<rect[j+2]<=frame['size'][j] for j in (0,1)):
                continue
            hit=agreement(frame,token,rect)
            if hit is None:
                continue
            matches.append([layer,hit])
        if not matches:
            continue
        require(all(tuple(x) not in seen for x in matches))
        seen.update(tuple(x) for x in matches)
        found.append(dict(index=n,pin=pin(token),matches=matches,
                          previous=any(tuple(x) in old for x in matches)))
    return found


def compile_native():
    units,layout,path=L.inputs()
    source=trusted('visual-review',VISUAL)
    require(source['revision']==layout['revision'])
    visual={x['unit']:x for x in source['images']}
    require(len(visual)==9 and set(visual)=={k for k,v in units.items() if not v['text']})
    scans=readings(units,layout)
    lex=lexicon(units,layout)
    book=PdfReader(path)
    api,handle=engine()
    results={}
    try:
        for k,review in visual.items():
            u=units[k]
            require(not review['approved'] and not review['transcribed'] and not u['text'] and
                    u['status']=='review-only' and u['approval']=='withheld')
            page=book.pages[u['pdf']-1]
            require(not page.rotation)
            sample,image=capture(page,review)
            try:
                layer=words(api,handle,ImageOps.autocontrast(image),2,11)
                require(list(image.size)==layer['size'])
                crop=list(map(float,page.cropbox))
                media=list(map(float,page.mediabox))
                pairs=corroborate(sample,layer,scans[k]['layers'],crop,media,lex[k]['pairs'])
                results[k]=dict(record=sample,layer=layer,crop=crop,media=media,pairs=pairs,
                    raw=fingerprint(image),source=g.checksum(review),transcribed=False)
            finally:
                image.close()
    finally:
        api.TessBaseAPIDelete(handle)
    return dict(format='andnd.native-words.1',revision=layout['revision'],permissions=[],
        authority='citation-only',inputs=[VISUAL,INVENTORY,LEXICON,MODEL,ENGINE,LEPT],pages=results)


def read_native():
    g.src.ensure_private(FOLDER,True)
    g.src.ensure_private(FOLDER/NAME)
    require(g.digest(FOLDER/NAME)==NATIVE)
    return g.read(FOLDER/NAME)


def local_evidence():
    from visual_review import poppler
    native=read_native()
    units,layout,path=L.inputs()
    old=readings(units,layout)
    require(layout['revision']==native['revision'] and native['permissions']==[])
    api,handle=engine()
    results={}
    try:
        for k,row in native['pages'].items():
            oldpairs={v['index'] for v in row['pairs']}
            options=[(n,w) for n,w in enumerate(row['layer']['words']) if w[4]>=60 and len(norm(w[5]))>=2]
            if not options:
                results[k]=[]
                continue
            full=poppler(path,units[k]['pdf'],4)
            require(fingerprint(full)==old[k]['layers'][2]['pixels'])
            observations=[]
            for n,w in options:
                # Do not turn a second reading of the same mark into another
                # citation. Prior comparisons are retained as controls only.
                x,t,r,b=project(row['record'],w,row['media'],4)
                require(0<=x<r<=full.width and 0<=t<b<=full.height)
                mx,my=max(8,(b-t)//2),max(6,(b-t)//5)
                clip=[max(0,x-mx),max(0,t-my),min(full.width,r+mx),min(full.height,b+my)]
                with full.crop(clip) as image:
                    detail=words(api,handle,image,4,7)
                rect=[x-clip[0],t-clip[1],r-clip[0],b-clip[1]]
                word=norm(w[5])
                match=agreement(detail,word,rect)
                conflict=False
                for i,frame in enumerate(old[k]['layers']):
                    box=project(row['record'],w,row['media'] if i==2 else row['crop'],frame['scale'])
                    conflict |= any(v[4]>=60 and iou(v,box)>=500 and norm(v[5]) and norm(v[5])!=word
                                    for v in frame['words'])
                supported=(match is not None and not conflict and len(word)>=3 and word.isalpha() and
                    w[4]>=70 and detail['words'][match][4]>=70 and iou(rect,detail['words'][match])>=600)
                observations.append(dict(index=n,source=pin(word),rect=rect,clip=clip,reading=detail,hit=match,
                    conflict=conflict,previous=n in oldpairs,state='supported' if supported else 'withheld'))
            full.close()
            results[k]=observations
    finally:
        api.TessBaseAPIDelete(handle)
    return dict(format='andnd.native-crops.1',revision=native['revision'],permissions=[],
        authority='citation-only',inputs=[NATIVE,INVENTORY],pages=results)

LOCAL='d954bce22fa12738b0800ee8e2783939baaf37181fd16f06b05e1693a904b082'
