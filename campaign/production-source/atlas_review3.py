"""Third source pass. Reconcile sheet, raw line, optical word and individual citations.
No compiled item can authorize a narrative, state change, event or route.
"""
from collections import defaultdict,Counter
from bisect import bisect_left
from math import ceil,floor
import re
from hashlib import sha256
import atlas
from atlas import g,L,pin,require,trusted,ATLAS,get
from atlas_lexicon import lexicon,LEXICON,norm,current,locate
from atlas_ocr import readings,INVENTORY,FOLDER,seal
from atlas_views import POSITIONS,VISUAL,AUDIT,CLAIMS,TABLES,CLAUSES
from visual_review import poppler,fingerprint

def normalized(raw):
    tokens=list(re.finditer(r'\S+',raw))
    offsets=[];out=[]
    for t in tokens:
        if out:offsets.append(t.start()-1)
        offsets.extend(range(t.start(),t.end()))
        out.append(t[0])
    return ' '.join(out),offsets

def sheet_lines(layer,offsets,unit,lex):
    lines=layer.splitlines(keepends=True)
    cuts=[0]
    for line in lines:cuts.append(cuts[-1]+len(line))
    records=[]
    for n,tag in unit['headings']:
        require(0<=n<len(lines) and type(tag) is str)
        start,end=cuts[n:n+2]
        a,b=[bisect_left(offsets,x) for x in (start,end)]
        while a<b and unit['text'][a].isspace():a+=1
        while b>a and unit['text'][b-1].isspace():b-=1
        cue=unit['text'][a:b]
        exact=bool(norm(tag)) and norm(cue)==norm(tag)
        proof=locate(lex,a,b) if exact and a<b else None
        records.append(dict(line=n,start=a,end=b,token=pin(tag),linePin=pin(layer[start:end]),
                            status='located' if proof else 'hold',proof=proof))
    return records

def refs(rows,layer,offsets,unit,lex):
    links=[]
    for row in rows:
        start=row['offset'];end=row['end']
        content=layer[row['basis']]
        require(pin(content)==row['source'])
        if row['token']:require(pin(content[start:end])==row['token'])
        proof=None
        if row['basis']=='layer' and row['token']:
            a,b=(bisect_left(offsets,n) for n in (start,end))
            require(norm(content[start:end])==norm(unit['text'][a:b]))
            if a<b:proof=locate(lex,a,b)
        links.append(dict(id=row['id'],basis=row['basis'],proof=proof,source=row['source'],
                     span=[start,end],token=row['token'],status='located' if proof else
                     ('annotation' if row['basis']!='layer' else 'hold')))
    return links

def inspect(k,doc,path,layer,unit,meta,lex,scan,geo,items,edges):
    raw=layer['layer']
    normalized_text,offsets=normalized(raw)
    require(unit['text']==normalized_text and pin(raw)==unit['pin']==lex['source'])
    heads=sheet_lines(raw,offsets,unit,lex)
    lineage=refs(edges,layer,offsets,unit,lex)
    page=doc[unit['pdf']-1]
    try:
        cl,_,_,ct=page.get_bbox();ml,_,_,mt=page.get_mediabox()
        dx,dy=cl-ml,mt-ct
    finally:page.close()
    im=poppler(path,unit['pdf'],1.5)
    failed=[];counts=Counter()
    # Check each word-sized footprint against an independent, uncropped raster.
    for i,w in enumerate(lex['spans']):
        counts[w[5]]+=1
        if w[5] not in ('glyph','optical'):
            failed.append([i,w[5]]);continue
        a,t,r,b=w[4]
        box=[floor(a/2+1.5*dx),floor(t/2+1.5*dy),ceil(r/2+1.5*dx),ceil(b/2+1.5*dy)]
        require(0<=box[0]<box[2]<=im.width and 0<=box[1]<box[3]<=im.height)
        low,high=im.crop(box).getextrema()
        if high-low<10:failed.append([i,'second-contrast'])
    checks=[]
    for j,entry in enumerate(geo):
        lines=entry['lines']
        require(all(sha256(im.crop(pair[1]['pixels']).tobytes()).hexdigest()==pair[1]['pin']
                and pair[1]['contrast']>=10 for pair in lines))
        key=entry['kind'],entry['offset']
        identity,span=items.pop(key)
        proof=locate(lex,*span) if span else None
        if proof:
            a,b=proof['indices']
            if any(a<=i<b for i,_ in failed):proof=None
        checks.append(dict(identity=identity,kind=key[0],position=j,geometry=g.checksum(entry),
                       proof=proof,status='located' if proof else 'box-only'))
    require(not items)
    return dict(unit=k,raw=unit['pin'],layer=meta['comparison'],raster=fingerprint(im),size=list(im.size),
                headings=heads,links=lineage,positions=checks,words=dict(counts),exceptions=failed,
                imageEvidence=lex.get('pairs',[]),imageOnly=not raw.strip(),review='authoring-only',
                exceptionSpans=meta['disagreements'],altReadings=[pin(layer[z]) for z in ('reading','review')],
                digest=g.checksum(scan))

def cited():
    claims=trusted('atlas-claims',CLAIMS)
    root=trusted('atlas',ATLAS)
    tables=trusted('atlas-tables',TABLES)
    clauses=trusted('atlas-clauses',CLAUSES)
    entries=defaultdict(dict)
    def add(k,kind,offset,identity,span):
        require((kind,offset) not in entries[k])
        entries[k][kind,offset]=(identity,span)
    for r in [*root['rules'],*claims['markers'],*(r for r in claims['extras'] if r['options'])]:
        kind=r.get('kind','check' if 'checks' in r else 'additional')
        add(r['unit'],kind,r['offset'],r['id'],[r['offset'],r['end']])
    for r in clauses['branches']:
        for kind in ['when','consequence']:
            span=r[kind]['span']
            add(r['unit'],kind,span[0],r['marker'],span)
    for r in tables['sections']:
        for t in r['dice']:
            if t['state']=='intervals':
                for b in t['rows']:
                    add(r['unit'],'range',b['locator'],g.checksum(b),None)
    return entries

def build():
    units,layout,layers=atlas.originals()
    _,_,path=L.inputs()
    words=lexicon(units,layout)
    frames=readings(units,layout)
    geometry=trusted('atlas-positions',POSITIONS)['pages']
    prior=trusted('atlas',ATLAS)
    source=trusted('atlas-audit',AUDIT)
    items=cited()
    grouped=defaultdict(list)
    for r in prior['edges']:grouped[r['unit']].append(r)
    pages={}
    with L.pdf.PdfDocument(path) as doc:
        for meta in layout['units']:
            k=meta['unit']
            pages[k]=inspect(k,doc,path,layers[k],units[k],meta,words[k],frames[k],
                            geometry.get(k,{}).get('spans',[]),items.pop(k,{}),grouped.pop(k,[]))
    require(not grouped and not items)
    groups=[]
    for r in layout['groups']:
        ids=r['review']
        if not ids:continue
        controls=[]
        for kind,k in r['layoutSamples'].items():
            require(k in ids and (','.join(units[k]['risks']) or 'ordinary')==kind)
            passed=next((i for i,w in enumerate(words[k]['spans']) if w[5]=='optical' and
                         all(x[0]!=i for x in pages[k]['exceptions'])),None)
            controls.append(dict(layout=kind,unit=k,word=passed,proof=pages[k]['raster']))
        groups.append(dict(group=r['group'],units=ids,controls=controls,projection='restricted'))
    return dict(format=3,revision=layout['revision'],source=layout['source'],purpose='citations',
                inputs=[INVENTORY,LEXICON,AUDIT,POSITIONS,ATLAS,VISUAL],permissions=[],groups=groups,pages=pages)

REVIEW='61aea0c2bb118c73c80042487cea5bbf519a00074a850b739b741b975c3a52f2'

def stored():
    g.src.ensure_private(FOLDER,True)
    file=FOLDER/'review.json'
    g.src.ensure_private(file)
    require(g.digest(file)==REVIEW)
    return g.read(file)
