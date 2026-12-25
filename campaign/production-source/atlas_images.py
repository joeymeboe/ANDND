"""Read the allowed review images and reopen the two exceptional marker boxes."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import subprocess
import re
from PIL import Image,ImageStat,ImageChops
from atlas import get, require, pin, g, L, READING

def render(path,n):
    # No rendering of page ranges.  The caller selects eligible units only.
    result=subprocess.run(['pdftoppm','-f',str(n),'-l',str(n),'-singlefile',
                           '-r','108','-gray',str(path)],capture_output=True,timeout=25)
    require(result.returncode==0)
    im=Image.open(BytesIO(result.stdout)).convert('L')
    require(im.width>600 and im.height>600)
    return im

def reopen(path,page,meta):
    bitmap=page.render(scale=.5)
    try:
        base=bitmap.to_pil().convert('L')
        require(sha256(base.tobytes()).hexdigest()==meta['raster']['pin'])
    finally:
        bitmap.close()
    other=render(path,meta['pdf'])
    # Compare the entire page and individual tiles. The printed frame and
    # the scanned layer can differ by a pixel at a crop boundary.
    full=(64,80)
    delta=ImageChops.difference(base.resize(full,Image.Resampling.BOX),
                                other.resize(full,Image.Resampling.BOX))
    avg=round(ImageStat.Stat(delta).mean[0]*1000)
    return other, dict(raster=meta['raster']['pin'], independent=sha256(other.tobytes()).hexdigest(),
        dimensions=list(other.size), meanMilli=avg,peak=delta.getextrema()[1])

def redress(page,meta,u,spot,rendered):
    text=page.get_textpage()
    try:
        bounded=text.get_text_bounded()
        require(pin(bounded)==meta['comparison'])
        glyphs=''.join(chr(L.raw.FPDFText_GetUnicode(text,i)) for i in range(text.count_chars()))
        stream,idx=L.clean(glyphs)
        require(L.clean(bounded)[0]==stream)
        start,end=spot['offset'],spot['end']
        key=L.clean(u['text'][start:end])[0]
        extra=None
        if spot['status']=='disputed':
            # The earlier check treated a zero-width insertion on a previous
            # line as a change to the next word. Only release this *location*
            # if the two extraction layers and physical separation agree.
            delta,=[d for d in meta['disagreements'] if d['source']==[start,start]]
            a,b=delta['comparison']
            require(len(L.clean(bounded[a:b])[0])==1 and bounded[a:b].endswith('\r\n'))
            require(L.clean(bounded[b:])[0][:50]==L.clean(u['text'][start:])[0][:50])
            before=len(L.clean(bounded[:b])[0])
            ids=idx[before:before+len(key)]
            extra=L.boxes(page,text,[idx[before-1]])[0]
            box,=L.boxes(page,text,ids)
            require(extra[3]<box[1] and extra[0]>box[2])
        else:
            require(spot['status']=='review-image')
            ids=spot['glyphs']
        require(''.join(glyphs[i] for i in ids).lower()==key)
        boxes=L.boxes(page,text,ids)
        require(boxes)
        tiles=[]
        w,h=page.get_size()
        hd=page.render(scale=4)
        try:
            other=hd.to_pil().convert('L')
        finally:
            hd.close()
        for box in boxes:
            l,t,r,b=box
            lo=rendered.crop((int(l*1.5),int(t*1.5),round(r*1.5),round(b*1.5)))
            hi=other.crop((l*4,t*4,r*4,b*4))
            tiles.append(dict(box=box,checks=[im.getextrema()[1]-im.getextrema()[0] for im in (lo,hi)],
                              controls=[sha256(im.tobytes()).hexdigest() for im in (lo,hi)]))
        passed=all(min(z['checks'])>=10 for z in tiles)
        return dict(offset=start,end=end,kind=spot['kind'],before=spot['status'],lines=tiles,
                    separate=extra,state='located' if passed else 'withheld',interpretation=False)
    finally:
        text.close()

def inspect():
    units,layout,path=L.inputs()
    loc={r['unit']:r['spots'] for r in get('locators')['pages']}
    require(g.digest(g.SOURCE/'reading/pages.tsv')==READING)
    readings={r['unit']:r for r in g.table(g.SOURCE/'reading/pages.tsv') if r['unit'] in units}
    samples={k for group in layout['groups'] for k in group['layoutSamples'].values()}
    extra={k for k,u in units.items() if u['figures'] or not u['text']}
    results=[]
    with L.pdf.PdfDocument(path) as doc:
        for row in layout['units']:
            k=row['unit']; u=units[k]
            held=[s for s in loc.get(k,[]) if s['status']!='located']
            if k not in samples|extra and not held:
                continue
            page=doc[u['pdf']-1]
            try:
                image,details=reopen(path,page,row)
                note=readings[k]['observation']
                sparse=not u['text']
                if sparse:
                    require(len(note)>30 and row['raster']['levels'] and not u['checks'])
                roles=['image'] if sparse else []
                if k in samples: roles.append('control')
                if u['figures']: roles.append('illustrated')
                if held: roles.append('marker')
                results.append(dict(unit=k,roles=roles,source=u['pin'],prior=pin(note),render=details,
                    labels=list(u['figures']),marker=[redress(page,row,u,s,image) for s in held],
                    review='map-transcription' if sparse and u['figures'] else
                           'illustration-review' if sparse else 'compare',allow=[]))
            finally:
                page.close()
    return dict(authority='authoring-only',revision=layout['revision'],readings=READING,records=results)
