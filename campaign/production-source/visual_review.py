"""Private, read-only reconciliation of image-only units and disputed locator crops.

The fractional transform differs for legacy locator boxes and pdfplumber
boxes. Only the former were computed against the cropped page height.
"""
from collections import Counter
from hashlib import sha256
from io import BytesIO
from math import ceil, floor, isfinite
import os
from pathlib import Path
import re
import subprocess
from tempfile import NamedTemporaryFile

from PIL import Image
import guide as g
import locators as L
from atlas import get, pin, READING

require=g.require


def corrected_box(page, box, scale=1, *, media=False, size=None, plumber=False):
    """Convert legacy line rectangles to integer pixel edges, no rotation.

    Default is a PDFium render of page.get_bbox(). Use media=True for the
    default Poppler render, size=image.size for exact clipping. plumber=True
    only for top-left MediaBox coordinates from pdfplumber.
    """
    require(page.get_rotation()==0 and type(scale) in (int,float) and isfinite(scale) and scale>0)
    require(len(box)==4 and all(type(v) in (int,float) and isfinite(v) for v in box))
    l,t,r,b=box
    require(l<r and t<b)
    ml,mb,mr,mt=page.get_mediabox()
    cl,cb,cr,ct=page.get_bbox()
    x0,y0,x1,y1=(ml,mb,mr,mt) if media else (cl,cb,cr,ct)
    dx=(ml if plumber else 0)-x0
    dy=y1-(mt if plumber else page.get_height())
    if not media and not plumber:
        # Avoid accidental off-by-one from subtracting two float32 values.
        require(abs(dy-cb)<0.001)
        dy=cb
    w,h=size if size is not None else (ceil((x1-x0)*scale),ceil((y1-y0)*scale))
    require(all(type(n) is int and n>0 for n in (w,h)))
    left,top=max(0,floor((l+dx)*scale)),max(0,floor((t+dy)*scale))
    right,bottom=min(w,ceil((r+dx)*scale)),min(h,ceil((b+dy)*scale))
    require(left<right and top<bottom)
    return [left,top,right,bottom]


INPUT_SET='4412270501ae769e80c2c54ec9984c53c6b31ab9393d52127f9d2ddc4317a98f'


def load():
    units,layout,path=L.inputs()
    files=[g.WORK/'atlas-images.json',g.STAGE/'register.json',g.SOURCE/'illustrations.tsv',
           g.SOURCE/'inventory.tsv',g.SOURCE/'page-baseline.tsv',g.WORK/'disputes.json']
    require(pin(''.join(g.digest(f) for f in files))==INPUT_SET)
    for f in (files[0],files[-1]):
        g.src.ensure_private(f)
    require(g.digest(g.SOURCE/'reading/pages.tsv')==READING)
    atlas=g.read(files[0])
    require(atlas['revision']==layout['revision'] and atlas['readings']==READING)
    ca={k:r for r in atlas['records'] if (k:=r['unit']) in units}
    require(len(ca)==len(atlas['records'])==111 and all(not x['allow'] for x in ca.values()))
    observations={r['unit']:r for r in g.table(g.SOURCE/'reading/pages.tsv') if r['unit'] in units}
    register=g.read(files[1])
    require(register['source']==layout['source'])
    return units,layout,path,ca,observations,register


def poppler(path,n,scale):
    result=subprocess.run(['pdftoppm','-f',str(n),'-l',str(n),'-singlefile',
        '-r',str(72*scale),'-gray',str(path)],capture_output=True,timeout=30)
    require(result.returncode==0)
    return Image.open(BytesIO(result.stdout)).convert('L')


def raster(page,scale):
    bitmap=page.render(scale=scale)
    try:
        return bitmap.to_pil().convert('L')
    finally:
        bitmap.close()


def fingerprint(image):
    return sha256(image.tobytes()).hexdigest()


def measure(image,box):
    patch=image.crop(box)
    low,high=patch.getextrema()
    dark=sum(patch.histogram()[:128])
    return dict(box=box,pin=fingerprint(patch),range=[low,high],ink=dark,
                perThousand=round(1000*dark/(patch.width*patch.height)))


def corroborate(proofs):
    # A high local range alone can be caused by speckle. A missing stroke
    # remains disputed even if both OCR streams agree on a spelling.
    require(len(proofs)==3)
    return (all(x['range'][1]-x['range'][0]>=10 and x['perThousand']>=10 for x in proofs)
            and max(x['perThousand'] for x in proofs)-min(x['perThousand'] for x in proofs)<=80)


def compare(page,path,n,boxes,*,plumber):
    measurements=[[] for _ in boxes]
    for media,scale in ((False,4),(True,4),(False,8)):
        im=poppler(path,n,scale) if media else raster(page,scale)
        try:
            for group,box in zip(measurements,boxes):
                edges=corrected_box(page,box,scale,media=media,size=im.size,plumber=plumber)
                group.append(dict(measure(im,edges),scale=scale,media=media))
        finally:
            im.close()
    return [dict(original=list(box),measurements=samples,supported=corroborate(samples))
            for box,samples in zip(boxes,measurements)]


def image_unit(page,original,path,u,atlas,inventory,baseline,illustrations,observations,register):
    from pypdf.generic import ContentStream
    k=u['id']
    require(not u['text'] and not u['checks'] and not u['headings'] and not u['keys'])
    require('image' in atlas['roles'] and atlas['labels']==u['figures'] and not atlas['allow'])
    item=original.pages[u['pdf']-1]
    require(item.extract_text().strip()=='')
    stream=ContentStream(item.get_contents(),original).operations
    require(not any(t in (b'Tj',b'TJ',b"'",b'"') for args,t in stream))
    resources=item['/Resources']['/XObject'].get_object()
    painted=[]
    for args,op in stream:
        if op==b'Do':
            obj=resources[args[0]].get_object()
            require(obj['/Subtype']=='/Image')
            data=obj.get_data()
            require(len(data)>10000)
            painted.append(dict(pin=sha256(data).hexdigest(),dimensions=[int(obj['/Width']),int(obj['/Height'])]))
    require(len(painted)==len(resources)==2)
    require(fingerprint(raster(page,.5))==atlas['render']['raster'])
    require(fingerprint(poppler(path,u['pdf'],1.5))==atlas['render']['independent'])
    prior=observations[k]['observation']
    require(pin(prior)==atlas['prior'] and prior==inventory[k]['observed'])
    require(int(baseline[k]['pdf'])==u['pdf'] and register['units'][k]['observed']==[u['pdf']])
    records=[]
    for fig in u['figures']:
        r=register['illustrations'][fig]
        require(int(r['pdf_start'])==u['pdf'] and str(r['printed_start'])==baseline[k]['printed_nominal'])
        require(r['contents_reference'].lower() in baseline[k]['contents_visual'].lower())
        matches=[x for x in illustrations if x['pdf_start']==str(u['pdf'])
                 and x['type']==r['type'] and x['contents_reference']==r['contents_reference']]
        require(len(matches)==1)
        terms=re.findall(r'[a-z]+',r['contents_reference'].lower())
        require(terms and all(re.search(r'\b'+re.escape(t)+r'\b',prior.lower()) for t in terms))
        exact=r['contents_reference'].lower() in prior.lower()
        records.append(dict(index=fig,titlePin=pin(r['contents_reference']),
                       label='literal' if exact else 'parts-only',transcribed=False))
    return dict(unit=k,images=painted,prior=atlas['prior'],source=atlas['render']['raster'],
                second=atlas['render']['independent'],registration=records,
                review='registered-figure' if records else 'unregistered-image',
                approved=False,transcribed=False)


def inspect():
    import pypdf
    from audit_layout import verify_crop
    units,layout,path,atlas,observations,register=load()
    sparse={k for k,u in units.items() if not u['text']}
    require(len(sparse)==9)
    inventory={x['unit']:x for x in g.table(g.SOURCE/'inventory.tsv') if x['unit'] in sparse}
    baseline={x['unit']:x for x in g.table(g.SOURCE/'page-baseline.tsv') if x['unit'] in sparse}
    illustrations=g.table(g.SOURCE/'illustrations.tsv')
    source=pypdf.PdfReader(path)
    disputes={x['unit']:x for x in g.read(g.WORK/'disputes.json')['records']}
    require(len(disputes)==2)
    images=[]; glyphs=[]; markers=[]
    spots={x['unit']:x['spots'] for x in get('locators')['pages']}
    marker_keys={k for k,r in atlas.items() if any(x['state']=='withheld' for x in r['marker'])}
    require(len(marker_keys)==1 and (sparse|set(disputes)|marker_keys)<=set(units))
    with L.pdf.PdfDocument(path) as doc:
        for row in layout['units']:
            k=row['unit']
            if k not in sparse and k not in disputes and k not in marker_keys:
                continue
            u=units[k]
            require(u['status']=='review-only' and u['approval']=='withheld'
                    and row['pdf']==u['pdf'] and row['source']==u['pin'])
            page=doc[u['pdf']-1]
            try:
                require(fingerprint(raster(page,.5))==row['raster']['pin'])
                if k in sparse:
                    images.append(image_unit(page,source,path,u,atlas[k],inventory,baseline,
                                              illustrations,observations,register))
                if k in disputes:
                    mark=disputes[k]
                    require(verify_crop(page,row,mark)==row['glyphReview'])
                    proof,=compare(page,path,u['pdf'],[mark['box']],plumber=True)
                    glyphs.append(dict(unit=k,crop=mark['visual'],observation=proof,
                                       state='withheld',approval=False))
                if k in marker_keys:
                    earlier,=[m for m in atlas[k]['marker'] if m['state']=='withheld']
                    spot,=[s for s in spots[k] if s['offset']==earlier['offset'] and s['end']==earlier['end']]
                    require(spot['status']=='review-image' and not earlier['interpretation'])
                    require(spot['lines']==[f['box'] for f in earlier['lines']])
                    text=page.get_textpage()
                    try:
                        indices=spot['glyphs']
                        glyph=''.join(chr(L.raw.FPDFText_GetUnicode(text,i)) for i in indices)
                        require(L.clean(glyph)[0]==L.clean(u['text'][spot['offset']:spot['end']])[0])
                        require(L.boxes(page,text,indices)==spot['lines'])
                    finally:
                        text.close()
                    proofs=compare(page,path,u['pdf'],spot['lines'],plumber=False)
                    status='located' if all(t['supported'] for t in proofs) else 'withheld'
                    markers.append(dict(unit=k,offset=spot['offset'],end=spot['end'],state=status,
                                  lines=proofs,previous=earlier['state'],interpretation=False))
            finally:
                page.close()
    require(len(images)==9 and len(glyphs)==2 and len(markers)==1)
    return dict(format=1,inputs=INPUT_SET,revision=layout['revision'],authority='review-only',
                images=images,glyphs=glyphs,markers=markers)


def publish(record):
    dest=g.WORK/'visual-review.json'
    g.src.ensure_private(g.WORK,True)
    if not dest.exists():
        with NamedTemporaryFile(dir=g.WORK,prefix='visual-review-',delete=False) as pending:
            try:
                pending.write(g.encode(record))
                pending.flush()
                os.fsync(pending.fileno())
                os.link(pending.name,dest)
            finally:
                Path(pending.name).unlink(missing_ok=True)
    g.src.ensure_private(dest)
    require(dest.read_bytes()==g.encode(record))
