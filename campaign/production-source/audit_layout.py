"""Second-engine text and raster audit. Only locatable review work can advance."""
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from hashlib import sha256
from pathlib import Path
import re

import pypdfium2 as pdf
import guide as g

require=g.require
DISPUTES='fd2907e631a96010f6f33b60415327e989759e877771b5a732bbd81978725973'


def verify_crop(page,row,mark):
    """Re-render the two third-layer glyph disagreements from inspected coordinates."""
    require(mark['unit']==row['unit'] and mark['source']==row['source']
            and mark['comparison']==row['comparison'] and mark['disposition']=='withhold')
    require(row['disagreements'][0]['source']==[mark['offset'],mark['offset']+mark['span']])
    l,t,r,b=mark['box']
    w,h=page.get_size()
    require(15<l<r<w-15 and 8<t<b<h-8)
    raster=page.render(scale=mark['scale'],crop=(l-15,h-b-8,w-r-15,t-8))
    try:
        require(sha256(raster.to_pil().convert('L').tobytes()).hexdigest()==mark['visual'])
    finally:
        raster.close()
    return mark


def clean(text):
    """Return a comparison string and original indices. Never overwrite either source."""
    indices=[i for i,c in enumerate(text) if c.isascii() and c.isalnum()]
    return ''.join(text[i].lower() for i in indices),indices+[len(text)]


def inspect_page(page, u):
    # Comparing folded strings alone would silently accept a missing digit or
    # reordered column. Keep source spans for both sides of each disagreement.
    textpage=page.get_textpage()
    bitmap=page.render(scale=.50)
    try:
        secondary=textpage.get_text_bounded()
        image=bitmap.to_pil().convert('L')
        width,height=image.size
        width_pt,height_pt=page.get_size()
        require(width>0 and height>0)
        samples=[]
        count=textpage.count_chars()
        for j in range(8):
            at=(count*j)//8
            for index in range(at,min(at+80,count)):
                char=textpage.get_text_range(index,1)
                if len(char)!=1 or not char.isascii() or not char.isalnum():
                    continue
                l,b,r,t=textpage.get_charbox(index)
                box=[max(0,int(l*width/width_pt)-1),max(0,int(height-t*height/height_pt)-1),
                     min(width,int(r*width/width_pt)+2),min(height,int(height-b*height/height_pt)+2)]
                if not (box[0]<box[2] and box[1]<box[3]):
                    continue
                low,high=image.crop(box).getextrema()
                samples.append(dict(index=index,box=box,contrast=high-low))
                break
        raster=dict(size=[width,height],points=[round(width_pt),round(height_pt)],
                    pin=sha256(image.tobytes()).hexdigest(),levels=list(image.getextrema()),samples=samples)
    finally:
        bitmap.close()
        textpage.close()
    left,a=clean(u['text'])
    right,b=clean(secondary)
    mismatch=[]
    if left!=right:
        for tag,i,j,k,l in SequenceMatcher(None,left,right,autojunk=False).get_opcodes():
            if tag=='equal':
                continue
            mismatch.append(dict(op=tag,source=[a[i],a[j]],comparison=[b[k],b[l]]))
    digits=lambda txt:Counter(x for x in txt if x.isdigit())
    risk={}
    if len(u['text'])<200:
        risk['sparse']=[0,len(u['text'])]
    if u['figures']:
        risk['layout']=u['figures']
    if '\ufffd' in u['text']:
        risk['encoding']=[i for i,x in enumerate(u['text']) if x=='\ufffd']
    for name,marker in [('linked','dependency'),('table','table')]:
        offsets=[m.start() for m in re.finditer(g.MARKERS[marker],u['text'],re.I)]
        if offsets:
            risk[name]=offsets
    require(sorted(risk)==u['risks'])
    reasons=set()
    if not left or not right:
        reasons.add('image')
    if not samples or any(s['contrast']<10 for s in samples):
        reasons.add('raster')
    if mismatch:
        reasons.add('order' if Counter(left)==Counter(right) else 'text')
    if digits(left)!=digits(right):
        reasons.add('number')
    if 'encoding' in risk:
        reasons.add('glyph')
    if 'layout' in risk:
        reasons.add('illustration')
    if 'table' in risk:
        reasons.add('table-bounds')
    cases=[]
    for test in u['checks']:
        cue=test['cue']
        key=clean(cue)[0]
        before=u['text'][:test['offset']]
        ordinal=clean(before)[0].count(key)
        require(left.count(key)==right.count(key)>ordinal)
        found=list(re.finditer(re.escape(key),right))[ordinal]
        values=re.findall(r'[0-9]+',key)
        require(len(values)==1 and int(values[0])==test['check']['dc'])
        target=int(values[0])
        cases.append(dict(offset=test['offset'],comparison=[b[found.start()],b[found.end()]],
                          occurrence=ordinal,repeat=right.count(key)>1,
                          thresholds=[target-1,target],expected=[False,True],
                          approval='withheld'))
    observations=[]
    for category,offsets in u['markers'].items():
        if offsets:
            observations.append(dict(kind=category,offsets=offsets,
                 required={'condition':['satisfy','refuse'],'outcome':['succeed','fail'],
                    'table':['first','last','outside'],'dependency':['available','missing'],
                    'revelation':['witness','excluded'],'delayed':['before','due','after']}[category]))
    return dict(pdf=u['pdf'],unit=u['id'],group=u['section'],raster=raster,
                source=u['pin'],comparison=sha256(secondary.encode()).hexdigest(),
                inspection=sorted(reasons),disagreements=mismatch,flags=risk,thresholds=cases,
                review=observations,method='inspect-original' if reasons else 'compare-ordinary',
                status='pending')


def controls(queue,readings,layers,units,sections):
    # Stage 8 locators are relative to one of three distinct source layers.
    # The normalized citation text cannot substitute for those originals.
    ownership={u:s['id'] for s in sections for u in s['units']}
    require(len(ownership)==sum(len(s['units']) for s in sections)==len(units))
    all_refs=[]
    for group in sections:
        for ref in group['references']:
            key=ref['unit']
            require(key in layers and ownership[key]==group['id'])
            row=readings[key]
            source={'layer':layers[key],'reading':row['observation'],'review':row['review_note']}[ref['basis']]
            start=ref['offset']
            require(type(start) is int and 0<=start<len(source))
            destination=ref['destination']
            if ref['status']=='candidate':
                require(destination in layers and destination in ownership)
            else:
                require(destination is None and ref['status'] in {'reserved','external','unresolved'})
            all_refs.append(dict(unit=key,basis=ref['basis'],offset=start,
                digest=sha256(source.encode()).hexdigest(),owner=group['id'],
                destination=destination,review=ref['status'],
                targetGroup=ownership.get(destination)))
    require(len(all_refs)==sum(len(x['references']) for x in queue['pages'].values()))
    return all_refs


def compare(queue,reg,layers,units,sections,revision):
    path=Path(g.read(g.SOURCE/'manifest.json')['sources'][0]['locator'])
    notes=g.SOURCE/'reading/pages.tsv'
    require(g.digest(path)==queue['source'] and g.digest(notes)==queue['reading'])
    sources={u['id'] for u in units.values() if reg['units'][u['id']]['review']!='reserved.setup'}
    require(set(layers)==sources and len(sources)==237)
    readings={r['unit']:r for r in g.table(notes) if r['unit'] in sources}
    refs=controls(queue,readings,layers,units,sections)
    inspected=g.WORK/'disputes.json'
    g.src.ensure_private(inspected)
    require(g.digest(inspected)==DISPUTES)
    contested={x['unit']:x for x in g.read(inspected)['records']}
    require(len(contested)==2 and set(contested)<=sources)
    samples={}
    selected=[]
    work=[]
    doc=pdf.PdfDocument(path)
    try:
        require(len(doc)==len(units))
        for group in sections:
            enabled=[k for k in group['units'] if k in sources]
            fixtures=defaultdict(list)
            for k in enabled:
                u=units[k]
                require(u['status']=='review-only' and u['pdf']==reg['units'][k]['pdf'])
                require(sha256(layers[k].encode()).hexdigest()==u['pin'])
                page=doc[u['pdf']-1]
                try:
                    row=inspect_page(page,u)
                    if 'text' in row['inspection']:
                        row['glyphReview']=verify_crop(page,row,contested.pop(k))
                finally:
                    page.close()
                work.append(row)
                kind=','.join(u['risks']) or 'ordinary'
                fixtures[kind].append(k)
            picks={fmt:min(keys,key=lambda k:(bool(units[k]['bindings']),units[k]['pdf']))
                   for fmt,keys in fixtures.items()}
            selected.append(dict(group=group['id'],review=enabled,blocked=len(group['blocked']),
                     layoutSamples=picks,flags=sum(len(units[k]['risks']) for k in enabled),
                     controls=sum(len(units[k]['checks']) for k in enabled)))
            for fmt,k in picks.items():
                samples.setdefault(fmt,k)
    finally:
        doc.close()
    require(not contested and {r['unit'] for r in work}==sources and len(work)==len(sources))
    return dict(format=1,revision=revision,source=queue['source'],groups=selected,engine=str(pdf.PDFIUM_INFO),
                method='secondary-text-half-scale-grayscale',units=work,links=refs,
                samples=samples,authority='review-only')
