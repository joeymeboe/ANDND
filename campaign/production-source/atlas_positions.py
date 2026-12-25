"""Revision two source coordinates. Retain earlier byte pins for exact audit."""
from collections import defaultdict
from hashlib import sha256
from atlas import g,require,L,get,trusted,IMAGES
from atlas_claims import TABLES
from atlas_clauses import CLAIMS
from atlas_images import render
from visual_review import corrected_box

CLAUSES='ea0162e2b972e85543b3efb99509fceeb1413e6a284349da2ef6a0d4645d05b0'
def work(clauses):
    require(g.checksum(clauses)==CLAUSES)
    src=get('locators')
    overlay=trusted('atlas-images',IMAGES)
    extra=trusted('atlas-claims',CLAIMS)
    tables=trusted('atlas-tables',TABLES)
    tasks=defaultdict(list)
    overrides={r['unit']:m for r in overlay['records'] for m in r['marker']}
    for row in src['pages']:
        k=row['unit']
        for spot in row['spots']:
            lines=spot['lines']
            if spot['status']!='located':
                other=overrides.pop(k)
                require(other['offset']==spot['offset'])
                lines=[i['box'] for i in other['lines']]
            tasks[k].append((spot['kind'],spot['offset'],lines,spot['glyphs']))
    require(not overrides)
    for r in tables['sections']:
        for t in r['dice']:
            if t['state']!='intervals':continue
            for item in t['rows']:
                tasks[r['unit']].append(('range',item['locator'],[item['box']],list(range(item['locator'],item['end']))))
    for row in extra['extras']:
        if row['options']:
            tasks[row['unit']].append(('additional',row['offset'],row['lines'],row['glyphs']))
    for row in clauses['branches']:
        for side in ('when','consequence'):
            part=row[side]
            tasks[row['unit']].append((side,part['span'][0],part['lines'],[]))
    return tasks

def compile_positions(clauses):
    units,layout,path=L.inputs()
    tasks=work(clauses)
    out={}
    with L.pdf.PdfDocument(path) as doc:
        for k,samples in tasks.items():
            n=units[k]['pdf']
            page=doc[n-1]
            txt=page.get_textpage()
            try:
                pop=render(path,n)
                bitmap=page.render(scale=2)
                try:ium=bitmap.to_pil().convert('L')
                finally:bitmap.close()
                cl,cb,cr,ct=page.get_bbox()
                ml,mb,mr,mt=page.get_mediabox()
                records=[]
                for category,offset,lines,indices in samples:
                    require(lines)
                    evidence=[]
                    for line in lines:
                        scans=[]
                        for raster,scale,media in [(ium,2,False),(pop,1.5,True)]:
                            coords=corrected_box(page,line,scale,media=media,size=raster.size)
                            patch=raster.crop(coords)
                            lo,hi=patch.getextrema()
                            scans.append(dict(pixels=coords,contrast=hi-lo,pin=sha256(patch.tobytes()).hexdigest()))
                        evidence.append(scans)
                    passed=all(scan['contrast']>=10 for pair in evidence for scan in pair)
                    for index in indices:
                        x,y,r,t=txt.get_charbox(index)
                        for i,(left,top,scale) in enumerate(((cl,ct,2),(ml,mt,1.5))):
                            cx=((x+r)/2-left)*scale
                            cy=(top-(y+t)/2)*scale
                            require(any(l<=cx<rr and tt<=cy<b for l,tt,rr,b in
                                        (pair[i]['pixels'] for pair in evidence)))
                    records.append(dict(kind=category,offset=offset,lines=evidence,checked=len(indices),
                                        state='located' if passed else 'hold'))
                out[k]=dict(pin=units[k]['pin'],shifted=bool(cl or cb),spans=records)
            finally:
                txt.close();page.close()
    return dict(format=2,authority='authoring-only',permissions=[],revision=layout['revision'],parent=CLAUSES,
                images=['pdfium-crop-144dpi','poppler-media-108dpi'],pages=out)
