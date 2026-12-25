"""Check whether each disputed PDF character code paints any page pixels.

Construct an in-memory one-page control with identical advance widths, then
disable ink for only the disputed character. The original book never changes.
No PDF page, source text or rendered artwork is saved to the supplement.
"""
from io import BytesIO
from hashlib import sha256
import re
import subprocess
from PIL import Image,ImageChops
from pypdf import PdfReader,PdfWriter
from pypdf.generic import ContentStream,ArrayObject,NumberObject,ByteStringObject

from atlas import L,g,pin,require,trusted
from atlas_views import VISUAL
from atlas_precision import precision,PRECISION
from visual_review import corrected_box,raster,poppler,fingerprint
from atlas_ocr import FOLDER,seal

NAME='connection-image-glyphs.json'


def operations(doc,row):
    ops=ContentStream(row.get_contents(),doc).operations
    font=None
    terms=[]
    for i,(args,op) in enumerate(ops):
        require(op!=b'Tr')
        if op==b'Tf':
            font=row['/Resources']['/Font'][args[0]].get_object()
        elif op in (b'Tj',b'TJ'):
            require(font and len(args)==1)
            terms.append((i,font,args[0] if op==b'TJ' else args))
    return terms


def split(values,code):
    left=[]
    for i,obj in enumerate(values):
        if not isinstance(obj,(bytes,str)):
            left.append(obj)
            continue
        raw=bytes(obj) if isinstance(obj,bytes) else obj.original_bytes
        require(len(raw)%2==0)
        loc=[j for j in range(0,len(raw),2) if raw[j:j+2]==code]
        if not loc:
            left.append(obj)
            continue
        pos,=loc
        if pos:
            left.append(ByteStringObject(raw[:pos]))
        right=list(values[i+1:])
        if pos+2<len(raw):
            right.insert(0,ByteStringObject(raw[pos+2:]))
        for rest in right:
            if isinstance(rest,(str,bytes)):
                body=bytes(rest) if isinstance(rest,bytes) else rest.original_bytes
                require(all(body[j:j+2]!=code for j in range(0,len(body),2)))
        return left,right
    require(False)


def character(source,index,page,unit,meta,box):
    a,b=meta['disagreements'][0]['source']
    probe=L.clean(unit['text'][a:b])[0]
    require(len(probe)==1 and box==meta['glyphReview']['box'])
    terms=operations(source,source.pages[index])
    ml,_,_,mt=page.get_mediabox()
    candidates=[]
    tx=page.get_textpage()
    try:
        require(pin(tx.get_text_bounded())==meta['comparison'])
        for obj,(position,font,values) in zip(page.get_objects(filter=[1],textpage=tx),terms,strict=True):
            l,bot,r,t=obj.get_bounds()
            if not (l-ml<box[2] and r-ml>box[0] and mt-bot>box[1] and mt-t<box[3]):
                continue
            require(L.raw.FPDFTextObj_GetTextRenderMode(obj)==0 and font['/Encoding']=='/Identity-H')
            cmap=font['/ToUnicode'].get_data()
            require(cmap.count(b'beginbfchar')==1 and b'beginbfrange' not in cmap)
            table=cmap.split(b'beginbfchar')[1].split(b'endbfchar')[0]
            keys=[(bytes.fromhex(x.decode()),bytes.fromhex(y.decode()).decode('utf-16be'))
                  for x,y in re.findall(rb'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>',table)]
            eligible=[pair for pair in keys if L.clean(pair[1])[0]==probe]
            require(len(eligible)==1)
            code,value=eligible[0]
            require(len(code)==2)
            split(values,code)
            candidates.append(dict(position=position,code=code,source=unit['pin'],span=[a,b],
                proof=pin(unit['text'][a:b]),cmap=sha256(cmap).hexdigest(),decoded=pin(value),
                expanded=len(value)>1,objectEmpty=(r<=l or t<=bot)))
    finally:
        tx.close()
    only,=candidates
    return only


def control(source,index,record,invisible):
    writer=PdfWriter()
    page=writer.add_page(source.pages[index])
    stream=ContentStream(page.get_contents(),writer)
    ops=list(stream.operations)
    n=record['position']
    values,opcode=ops[n]
    require(opcode in (b'Tj',b'TJ'))
    left,right=split(values[0] if opcode==b'TJ' else values,record['code'])
    replacement=[]
    if left:
        replacement.append(([ArrayObject(left)],b'TJ'))
    replacement.extend([([NumberObject(3 if invisible else 0)],b'Tr'),
                        ([ByteStringObject(record['code'])],b'Tj'),
                        ([NumberObject(0)],b'Tr')])
    if right:
        replacement.append(([ArrayObject(right)],b'TJ'))
    ops[n:n+1]=replacement
    stream.operations=ops
    page.replace_contents(stream)
    out=BytesIO()
    writer.write(out)
    return out.getvalue()


def render(data,media,scale):
    if not media:
        with L.pdf.PdfDocument(data) as doc:
            page=doc[0]
            try:return raster(page,scale)
            finally:page.close()
    run=subprocess.run(['pdftoppm','-f','1','-l','1','-singlefile','-r',str(72*scale),
                        '-gray','-'],input=data,capture_output=True,timeout=30)
    require(run.returncode==0 and run.stdout)
    return Image.open(BytesIO(run.stdout)).convert('L')


def inspect():
    units,layout,path=L.inputs()
    old=trusted('visual-review',VISUAL)
    disputed=precision()
    source=PdfReader(path)
    evidence={}
    with L.pdf.PdfDocument(path) as doc:
        for previous in old['glyphs']:
            k=previous['unit']
            require(previous['state']=='withheld' and not previous['approval'])
            unit=units[k]
            require(unit['status']=='review-only' and unit['approval']=='withheld')
            meta,=[x for x in layout['units'] if x['unit']==k]
            require(meta['source']==unit['pin'] and len(meta['disagreements'])==1)
            box=previous['observation']['original']
            index=unit['pdf']-1
            page=doc[index]
            try:
                record=character(source,index,page,unit,meta,box)
                show=control(source,index,record,False)
                hide=control(source,index,record,True)
                record['encoded']=sha256(record.pop('code')).hexdigest()
                panels=[]
                for media,scale in ((False,3),(True,4)):
                    prior=disputed['pages'][k]['disputes'][int(media)]
                    require(prior['permission']=='withheld')
                    frame=poppler(path,index+1,scale) if media else raster(page,scale)
                    bounds=corrected_box(page,box,scale,media=media,size=frame.size,plumber=True)
                    require(bounds==prior['region'] and fingerprint(frame.crop(bounds))==prior['pin'])
                    base=render(show,media,scale)
                    masked=render(hide,media,scale)
                    require(base.size==frame.size==masked.size)
                    require(fingerprint(base)==fingerprint(frame))
                    delta=ImageChops.difference(base,masked)
                    painted=delta.getbbox()
                    hits=delta.width*delta.height-delta.histogram()[0]
                    local=delta.crop(bounds)
                    change=local.width*local.height-local.histogram()[0]
                    panels.append(dict(layer='media' if media else 'crop',scale=scale,
                        baseline=fingerprint(frame),counterfactual=fingerprint(masked),registered=bounds,
                        changed=hits,overlap=change,box=painted,delta=fingerprint(delta)))
                    for image in (frame,base,masked,delta,local):
                        image.close()
                evidence[k]=dict(record=record,renderings=panels,authority='withheld')
            finally:
                page.close()
    require(len(evidence)==2)
    return dict(format='andnd.glyph-controls.1',authority='citation-only',permissions=[],
                inputs=[VISUAL,PRECISION],revision=layout['revision'],evidence=evidence)

GLYPHS='c29563168b5926fc7ebec7d76bd7ffd1b9ba3b87c88cfe0c1c36ef862982400b'
