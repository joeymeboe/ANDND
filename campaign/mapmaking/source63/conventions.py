"""Look for repeated marker styles. Document keys filter evidence, never fill gaps."""
from collections import Counter

import cv2
import numpy as np
from PIL import Image

from . import detect, glyphs
from .extract import ocr


def _masks(rgb):
    hue, sat, value = cv2.split(cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV))
    vivid = (sat > 85) & (value > 75)
    bins = ((hue+5) % 180)//10
    totals = np.bincount(bins[vivid], minlength=18)
    covered = set()
    for index in totals.argsort()[::-1]:
        index = int(index)
        if totals[index] < 32 or len(covered) >= 9:
            break
        if index in covered:
            continue
        covered.update(((index-1)%18, index, (index+1)%18))
        diff = cv2.absdiff(hue, index*10)
        ink = vivid & ((diff < 10) | (diff > 170))
        if ink.mean() < .15:
            yield f'hue-{20*index}', ink.astype(np.uint8)
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    _, dark = cv2.threshold(gray, 0, 1, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)
    yield 'dark', dark
    yield 'light', 1-dark


def _styles(mask):
    """Limit grouping work on dense hatching. Recognize surrounding rings separately."""
    stats = cv2.connectedComponentsWithStats(mask)[2][1:]
    x, y, w, h, area = stats.T
    good = ((h >= 8) & (h <= 180) & (w >= .14*h) & (w <= 1.35*h)
            & (area >= .085*w*h) & (area <= .89*w*h))
    stats = stats[good]
    if len(stats) > 1800:
        stats = stats[stats[:,3].argsort()[-1800:]]
    rings, letters = [], []
    for x,y,w,h,area in stats.tolist():
        region = mask[y:y+h,x:x+w]
        if .84*h <= w <= 1.17*h and h >= 16:
            contours = cv2.findContours(region, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]
            contour = max(contours, key=cv2.contourArea)
            size = cv2.contourArea(contour)
            if size > .64*w*h and 12.566*size > .78*cv2.arcLength(contour, True)**2:
                rings.append((x+w/2,y+h/2,h))
                continue
        if area >= .15*w*h:
            letters.append((x,y,x+w,y+h))
    groups = {'ring': [], 'isolated': []}
    for box in glyphs._clusters(letters):
        x,y,r,b = box
        h = b-y
        if any(.21*d < h < .75*d and abs(x+r-2*cx) < .24*d and abs(y+b-2*cy) < .24*d
               for cx,cy,d in rings):
            groups['ring'].append(box)
            continue
        pad = max(2,round(.23*h))
        around = mask[max(0,y-pad):b+pad,max(0,x-pad):r+pad]
        if int(around.sum()) - int(mask[y:b,x:r].sum()) <= .04*h*h:
            groups['isolated'].append(box)
    for style, boxes in groups.items():
        sizes = Counter(b-y for x,y,r,b in boxes)
        def rank(box):
            h = box[3]-box[1]
            return sum(sizes[h+i] for i in (-1,0,1)), h
        repeated = [box for box in boxes if rank(box)[0] >= 2]
        if repeated:
            yield style, sorted(repeated, key=rank, reverse=True)


def _read(mask, trace):
    for height, mode in ((48,10),(80,8),(64,8)):
        tile = cv2.resize(255-mask*255, (round(height*mask.shape[1]/mask.shape[0]),height),
                          interpolation=cv2.INTER_CUBIC)
        if height == 64:
            tile = cv2.dilate(tile, np.ones((3,3),np.uint8))
            _, tile = cv2.threshold(tile, 128, 255, cv2.THRESH_BINARY)
        words = ocr(Image.fromarray(np.pad(tile,14,constant_values=255)),
                    psm=mode, whitelist='0123456789')
        key = ''.join(word['text'] for word in words)
        confidence = min((word['confidence'] for word in words), default=0)
        trace.append(dict(height=height, psm=mode, text=key, confidence=confidence,
                          contrast="thin-binary" if height == 64 else "cubic"))
        votes = [v for v in trace if v['text']==key and v['confidence'] >= .55]
        if (len(votes) >= 2 and key.isdecimal() and len(key) <= 3
                and (len(key)>1 or mask.shape[1] <= 1.12*mask.shape[0])):
            best = max(v['confidence'] for v in votes)
            if best >= .87 and not any(v['text'] != key and v['confidence'] >= .8 for v in trace):
                return key, best


def _merge(page, panel, hits):
    existing = [l for l in page['labels'] if l['panel']==panel['id']]
    pending = []
    for item in hits:
        overlaps = [l for l in existing+pending if detect._overlap(item['box'],l['box'])>.5]
        if overlaps:
            if any(l['text'] != item['text'] for l in overlaps):
                for label in overlaps:
                    if label in pending:
                        label['conflict'] = True
            continue
        pending.append(item)
    counts = Counter(l['text'] for l in pending+existing)
    for item in pending:
        if not item.get('conflict') and counts[item['text']]==1:
            panel['kind'] = 'map'
            page['labels'].append(item)


def recover(page, keys):
    records = page['conventions'] = []
    keys = {str(k) for k in keys if str(k).isdecimal()}
    if not keys or not page.get('image') or not page.get('panels'):
        return
    budget = 96
    with Image.open(page['image']) as source:
        for panel in sorted(page['panels'],key=lambda p: -detect._area(p['box'])):
            labels = [l for l in page['labels'] if l['panel']==panel['id']]
            missing = keys - {l['text'] for l in labels}
            if not missing or any(l['method']=='leader' for l in labels):
                continue
            if budget <= 0:
                records.append(dict(panel=panel['id'], status='budget exhausted'))
                break
            bounds = panel['box']
            excluded = list(detect._crossing_lines(page.get('lines',[]),bounds))
            excluded.extend(l['box'] for k in ('legends','captions') for l in page.get(k,[]))
            excluded.extend(l['box'] for l in page.get('lines',[])
                            if l.get('role') in ('caption','table','prose','heading'))
            rgb = np.asarray(source.crop(bounds).convert('RGB'))
            hits = []
            for ink, mask in _masks(rgb):
                if budget <= 0 or not missing - {l['text'] for l in hits}:
                    break
                for style, boxes in _styles(mask):
                    attempts, group = [], []
                    records.append(dict(panel=panel['id'], ink=ink, style=style,
                                        candidates=len(boxes), attempts=attempts))
                    for x,y,r,b in boxes[:min(36,budget)]:
                        rect = [v+bounds[i%2] for i,v in enumerate((x,y,r,b))]
                        if any(detect._inside(rect,box) for box in excluded):
                            continue
                        votes = []
                        attempts.append(dict(box=rect,votes=votes))
                        budget -= 1
                        try:
                            read = _read(mask[y:b,x:r],votes)
                        except (RuntimeError,OSError) as error:
                            records.append(dict(status='OCR unavailable',reason=type(error).__name__))
                            return
                        if read and read[0] in keys:
                            group.append(dict(text=read[0],confidence=read[1],box=rect,
                                              panel=panel['id'],method=f'ocr-{style}-{ink}'))
                    if len({l['text'] for l in group}) >= 2:
                        hits.extend(group)
            _merge(page,panel,hits)
