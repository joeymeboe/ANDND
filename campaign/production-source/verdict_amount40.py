"""Corroborate the printed quantity only. Keep the conflicting extraction intact."""
import re
from PIL import ImageOps
from atlas import require,g,L,pin
from atlas_rulebook import bound
import atlas_verdict as V
import atlas_verdict_views as views
from visual_review import raster,poppler

NAME='verdict-amount40'
INPUTS=[V.VERDICT,views.INDEX,V.optical.ENGINE,V.optical.MODEL,V.optical.LEPT,V.optical.INVENTORY]
def corroborate(page,path,number,stream,api):
    cl,_,_,ct=page.get_bbox();ml,_,_,mt=page.get_mediabox()
    first,last=stream[0],stream[-1]
    require(page.get_rotation()==0)
    proofs=[]
    for scale,image,dx,dy in [(5,raster(page,5),0,0),(4,poppler(path,number,4),cl-ml,mt-ct)]:
        x=round((first[0]/3+dx)*scale);y=round((min(w[1]for w in stream)/3+dy)*scale)
        right=round((last[2]/3+dx)*scale);bottom=round((max(w[3]for w in stream)/3+dy)*scale)
        crop=[x-6,y-5,right+6,bottom+5]
        require(0<=crop[0]<crop[2]<=image.width and 0<=crop[1]<crop[3]<=image.height)
        patch=ImageOps.expand(image.crop(crop),border=16,fill=255)
        result=V.optical.words(*api,patch,scale,7)
        require(not result.get('discarded') and len(result['words'])==len(stream))
        margins=[]
        for w,word in zip(stream,result['words'],strict=True):
            target=[round((t/3+(dx if j%2==0 else dy))*scale)-(x-22 if j%2==0 else y-21)
                    for j,t in enumerate(w[:4])]
            match=V.iou(word,target)
            require(match>=800 and word[4]>=90 and word[5]==w[5])
            margins.append(match)
        proofs.append(dict(scale=scale,crop=crop,pixels=result['pixels'],match=margins,receipt=g.checksum(result)))
    return proofs

def build():
    units,layout,path=L.inputs()
    verdict=V.verified();index=views.joins()
    require(g.checksum(index)==views.INDEX and verdict['revision']==layout['revision']==index['revision'])
    (token,r),=[(k,v)for k,v in verdict['rows'].items()if v['mode']=='extra']
    require(not r['passes'] and not r['permissions'] and not verdict['approvedEndings'])
    d=index['entries'][token]
    require(d['extended'] and d['group']==r['group'] and d['lane']=='extra' and not d['passes'])
    uid=r['unit'];page=units[uid];s=page['text']
    a,b=r['threshold']['end'],r['verdict']['start']
    words=V.optical.readings(units,layout)[uid]['layers'][0]['words']
    lo,hi=r['thresholdRun']['indices'][1],r['verdictRun']['indices'][0]
    stream=words[lo:hi]
    require(len(stream)==5 and g.checksum([pin(s[a:b]),stream])==r['excluded'])
    printed=[w[5] for w in stream]
    layer=s[a:b].strip(', ').split()
    require(printed[0]==layer[0]=='taking' and printed[2:]==layer[2:] and not layer[1].isdigit())
    require(printed[1].isdigit() and all(w[4]>=90 for w in stream))
    require(printed[3] in V.resolution.E.TYPES and printed[4]=='damage')
    require(s[b:r['verdict']['end']].lower()=='on a failed save')
    match=re.fullmatch(r'\(([1-9]\d?)d(4|6|8|10|12|20)\)',printed[2]);require(match)
    count,sides=map(int,match.groups())
    api=V.optical.engine()
    try:
        with L.pdf.PdfDocument(path)as book:
            renders=corroborate(book[page['pdf']-1],path,page['pdf'],stream,api)
    finally:api[0].TessBaseAPIDelete(api[1])
    # Use the quantity as an independent cross-check, never to pick an OCR
    # candidate. Do not infer an opposite branch from a clipped continuation.
    require(count<=20 and count*(sides+1)//2==int(printed[1]))
    return dict(format='printed-quantity.1',revision=layout['revision'],inputs=INPUTS,
        group=r['group'],entry=r['entry'],excluded=r['excluded'],source=page['pin'],views=d['views'],
        evidence=renders,discrepancy='extracted-text',row=g.checksum(r),
        quantity=dict(mean=int(printed[1]),number=count,sides=sides,category=printed[3]),
        success=None,eligibility=None,activation=None,permissions=[],authority='comparison-only')

DIGEST='f1143e1f69f1587c82f6a5a1639ceccd2d812bda3d66aa6681cc7a50398020b7'
def verified():
    d=bound(NAME,DIGEST)
    require(d['inputs']==INPUTS and d['authority']=='comparison-only' and not d['permissions'])
    return d
