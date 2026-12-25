"""Retry evidence from the drawing using a separately extracted text inventory."""
from collections import Counter, defaultdict
import re

import numpy as np
from PIL import Image, ImageDraw, ImageOps

from . import detect, glyphs, match
from .callouts import annotate
from .extract import ocr


def _outlines(image, panel, diagnostics):
    # A hollow typeface has nearly constant stroke width around a lighter digit.
    # Bound the entire exterior before removing paper. Adjacent outlined digits
    # often share a connected border despite their interiors being separate.
    offset = panel['box']
    gray = image.crop(offset)
    candidates = []
    for x, y, r, b in glyphs._candidates(gray, False):
        w, h = r-x, b-y
        if h < 12 or w < h * .3:
            continue
        tile = gray.crop((x-1,y-1,r+1,b+1)).point([0 if v >= 160 else 255 for v in range(256)])
        exterior = ImageOps.expand(tile, border=1, fill=0)
        ImageDraw.floodfill(exterior, (0,0), 128)
        inner = exterior.point([0]+[255]*255)
        bounds = ImageOps.invert(inner).getbbox()
        if not bounds:
            continue
        l,t,u,v = bounds
        gaps = (l-2,t-2,inner.width-u-2,inner.height-v-2)
        if min(gaps)<1 or max(gaps)-min(gaps)>max(1.5,h*.09) or v-t<h*.5 or u-l<w*.42:
            continue
        fraction = (np.asarray(inner)==0).sum()/(w*h)
        if not .1 <= fraction < .55:
            continue
        candidates.append((inner, [x+offset[0],y+offset[1],r+offset[0],b+offset[1]]))
    diagnostics.append(f'{panel["id"]} outlined glyph groups {len(candidates)}')
    # Prefer repeated stroke sizes on dense drawings. No missing number is
    # inferred by sequence, and candidates require an independent text key.
    heights = Counter(im.height for im,_ in candidates)
    for tile, rect in sorted(candidates,key=lambda e:(-heights[e[0].height],-e[0].height))[:128]:
        readings = defaultdict(list)
        for target,mode in ((72,7),(72,8),(48,8),(88,7)):
            size = (max(1,round(tile.width*target/tile.height)),target)
            sample = tile.resize(size,Image.Resampling.LANCZOS)
            words = ocr(ImageOps.expand(sample,border=target//5,fill=255),psm=mode,whitelist='0123456789')
            key = ''.join(w['text'] for w in words)
            if not key or not key.isdecimal() or len(key)>4:
                continue
            confidence = min(w['confidence'] for w in words)
            if confidence < .45:
                continue
            readings[key].append(confidence)
            if confidence >= .92 or len(readings[key])>=2:
                break
        if len(readings)!=1:
            continue
        key, support = next(iter(readings.items()))
        if max(support) >= .8 or len(support)>=2 and max(support)>=.62:
            yield dict(text=key,box=rect,method='ocr-outline',panel=panel['id'],
                       confidence=round(max(support),4),readings=len(support))


def _review_numeric(page, keys):
    diagnostics=page['diagnostics']
    if not page.get('image') or not page['panels'] or not keys:
        return
    with Image.open(page['image']) as src:
        image=src.convert('L')
    for panel in page['panels']:
        if any(l['panel']==panel['id'] and l['method']=='leader' for l in page['labels']):
            continue
        existing=[l for l in page['labels'] if l['panel']==panel['id']]
        if keys.issubset({l['text'] for l in existing}):
            continue
        bounds=panel['box']
        excluded=detect._crossing_lines(page['lines'],bounds)
        excluded=list(excluded)+[l['box'] for k in ('captions','legends') for l in page[k]]
        def qualified(item):
            return (item['text'] in keys and not any(detect._inside(item['box'],r) for r in excluded)
                    and not any(detect._overlap(item['box'],l['box'])>.5 for l in existing))
        try:
            proposed=[l for l in _outlines(image,panel,diagnostics) if qualified(l)]
        except (OSError, RuntimeError) as e:
            diagnostics.append(f'outline recognition unavailable ({type(e).__name__})')
            continue
        if len(proposed)<2 and not (len(keys)==1 and proposed):
            fallback=glyphs.numeric(image,bounds,diagnostics)
            for l in fallback:
                if qualified(l) and not any(detect._overlap(l['box'],other['box'])>.5 for other in proposed):
                    proposed.append(dict(l,panel=panel['id']))
        if not proposed:
            continue
        collisions=Counter(l['text'] for l in existing+proposed)
        accepted=[]
        for item in proposed:
            if collisions[item['text']] > 1:
                diagnostics.append(f'{panel["id"]} repeated visual key at {item["box"]}')
                continue
            accepted.append(item)
        if accepted:
            panel['kind']='map'
            page['labels'].extend(accepted)


def refine(pages, sources=None):
    from . import independent, recovery
    try:
        from . import conventions
    except ImportError:
        conventions = None
    for page in pages:
        independent.scan(page)
        if page.get('image') and page['panels']:
            annotate(page)
            for panel in page['panels']:
                if any(label['panel']==panel['id'] and label['method']=='leader' for label in page['labels']):
                    panel['kind']='map'
    sections=list(match._sections(pages,set()))
    keys={s['key'] for s in sections if s['key'].isdecimal() and s['description']['text']}
    identifiers={match._norm(s['key']) for s in sections if s['description']['text']}
    for page in pages:
        page.update(recovery=[],conventions=[])
        if conventions is not None:
            conventions.recover(page,keys)
        else:
            page['diagnostics'].append('convention detection unavailable (cv2)')
        _review_numeric(page,keys)
        recovery.retry(page,identifiers, (sources or {}).get(page['doc']))
        independent.merge(page,keys)


def illustrations(pages, locations):
    """A numbered figure alone cannot identify a room. Match a cited title or explicit room key."""
    links=[]
    for page in pages:
        for cap in page['captions']:
            title=cap['text']
            if not re.match(r'^(?:figure|fig\.|illustration|plate|detail|inset)\s',title,re.I):
                continue
            key=re.search(r'\b(?:room|area|location)\s+([A-Za-z]*\d+[a-z]?)\b',title,re.I)
            clean=match._norm(re.sub(r'^(?:figure|fig\.|illustration|plate|detail|inset)\s+(?:\d+[a-z]?\b)?[\s.:—-]*','',title,flags=re.I))
            refs=[]
            for loc in locations:
                if ((key and match._norm(key[1])==match._norm(loc['key'])) or
                        (len(clean)>2 and match._norm(loc['title'])==clean)):
                    refs.append({k:loc[k] for k in ('doc','panel','page','key')})
            links.append(dict(doc=page['doc'],page=page['page'],caption=cap,
                              matches=refs,state='linked' if len(refs)==1 else 'ambiguous' if refs else 'unlinked'))
    return links
