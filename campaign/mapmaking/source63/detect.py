"""Locate artwork and its annotations. These are visual candidates, never map geometry."""
import re

import numpy as np
from PIL import Image, ImageFilter, ImageOps


_CODE = re.compile(r'(?:[A-Z]{1,3}[-.]?)?\d{1,3}[a-zA-Z]?|[A-Z]')
_TITLE = re.compile(r'^(?:map|figure|fig\.|illustration|plate|floor|level|story|storey|variant|version|sheet|plan|diagram|detail|inset)\b|\b(?:floor|level|map|plan)$', re.I)
_KEY = re.compile(r'^(?:(?:map )?(?:legend|key)\s*[:–-]?\s*)?(\S{1,8})\s*(?:=|:|\s[-–—]\s)\s*(.{2,50})$', re.I)
_LEGEND = re.compile(r'^(?:map )?(?:legend|key)\b', re.I)
_FIGURE = re.compile(r'^(?:fig\.|figure|illustration|plate|detail|inset)\s+\d+[a-z]?\b', re.I)


def _area(b):
    return (b[2]-b[0]) * (b[3]-b[1])


def _join(a, b):
    return [min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])]


def _inside(a, b):
    return b[0]*2 <= a[0]+a[2] < b[2]*2 and b[1]*2 <= a[1]+a[3] < b[3]*2


def _overlap(a, b):
    w = min(a[2], b[2]) - max(a[0], b[0])
    h = min(a[3], b[3]) - max(a[1], b[1])
    return max(w, 0)*max(h, 0) / max(1, min(_area(a), _area(b)))


def _regions(image, words):
    # Mask recognized type before connecting nearby strokes on a small contrast grid.
    w, h = image.size
    k = max(1, (max(w, h)+359)//360)
    pixels = np.asarray(image).copy()
    for word in words:
        x, y, r, b = word['box']
        if word['confidence'] >= .45 and b-y < .09*h:
            pixels[y:b, x:r] = pixels[max(0, y-1), max(0, x-1)]
    pixels = np.pad(pixels, ((0, -h % k), (0, -w % k)), mode='edge')
    blocks = pixels.reshape(pixels.shape[0]//k, k, -1, k)
    dark = Image.fromarray(blocks.min((1, 3))).filter(ImageFilter.MinFilter(3))
    light = Image.fromarray(blocks.max((1, 3))).filter(ImageFilter.MaxFilter(3))
    active = np.asarray(light) - np.asarray(dark) > 42
    rows, cols = active.shape
    for j, i in zip(*np.nonzero(active)):
        if not active[j, i]:
            continue
        stack = [(int(i), int(j))]
        active[j, i] = False
        left = top = 10000
        right = bottom = count = 0
        while stack:
            x, y = stack.pop()
            count += 1
            left, top = min(x, left), min(y, top)
            right, bottom = max(x+1, right), max(y+1, bottom)
            for a, b in ((x-1, y), (x+1, y), (x, y-1), (x, y+1)):
                if 0 <= a < cols and 0 <= b < rows and active[b, a]:
                    active[b, a] = False
                    stack.append((a, b))
        box = [left*k, top*k, min(w, right*k), min(h, bottom*k)]
        if (count >= 50 and _area(box) >= .012*w*h and
                min(right-left, bottom-top) >= max(7, min(rows, cols)*.1)):
            yield box


def _panels(page, image):
    total = page['width'] * page['height']
    boxes = []
    images = [b for b in page['images'] if _area(b) >= total*.01]
    # Trust embedded bounds, except for a scan or backdrop spanning the page.
    candidates = [b for b in images if _area(b) < .84*total]
    if image is not None:
        candidates += sorted(_regions(image, page['words']), key=_area, reverse=True)
    for box in candidates:
        if not any(_overlap(box, other) > .55 for other in boxes):
            boxes.append(box)
    if not boxes and images and len(page['words']) < 12 and image is not None:
        lo, hi = image.getextrema()
        if hi-lo > 42:
            boxes.append(max(images, key=_area))
    return [dict(id=f'p{i}', box=b, kind='illustration')
            for i, b in enumerate(sorted(boxes, key=lambda a: (a[1], a[0])), 1)]


def _distance(a, b):
    return max(0, a[0]-b[2], b[0]-a[2]) + max(0, a[1]-b[3], b[1]-a[3])


def _context(lines, panels, result):
    reserved = []
    headings = [l['box'] for l in lines if _LEGEND.match(l['text'])]
    for line in lines:
        text, box = line['text'].strip(), line['box']
        if not text or len(text) > 90:
            continue
        height = box[3]-box[1]
        panel = min(panels, key=lambda p: _distance(box, p['box']))
        if _distance(box, panel['box']) > 10*height:
            continue
        ref = dict(panel=panel['id'], box=box)
        near_key = any(0 <= box[1]-b[3] <= height*8 and abs(b[0]-box[0]) < 3*height for b in headings)
        pair = _KEY.fullmatch(text)
        if near_key and not pair:
            pair = re.fullmatch(r'(\S{1,4})\s+(.{2,50})', text)
        if pair and (near_key or _LEGEND.match(text) or '=' in text or (len(pair[1]) == 1 and not pair[1].isalnum())):
            result['legends'].append(dict(**ref, symbol=pair[1], meaning=pair[2]))
        elif _FIGURE.match(text) or (_TITLE.search(text) and not re.search(r'[.!?]\s+[A-Z]', text)):
            result['captions'].append(dict(**ref, text=text))
            if 'title' not in panel or re.search(r'\b(level|floor)\b', text, re.I):
                panel['title'] = text
            if re.search(r'\b(map|floor|level|plan)\b', text, re.I):
                panel['kind'] = 'map'
        elif not _LEGEND.match(text):
            continue
        reserved.append(box)
    return reserved


def _runs(words):
    # Form short, spatially continuous runs even when the PDF has combined columns.
    groups = []
    for word in sorted(words, key=lambda t: t['box'][0]):
        x, y, r, b = word['box']
        for group in reversed(groups):
            _, yy, rr, bb = group[-1]['box']
            if (min(bb, b)-max(y, yy) > .5*min(b-y, bb-yy) and
                    -.15*(b-y) <= x-rr <= max(b-y, bb-yy)):
                group.append(word)
                break
        else:
            groups.append([word])
    return groups


def _labels(words, panel, reserved):
    words = [w for w in words if not any(_inside(w['box'], b) for b in reserved)]
    for run in _runs(words):
        if len(run) > 6:
            continue
        first = run[0]['text'].strip('()[]')
        code = first.rstrip('.:')
        if _CODE.fullmatch(code):
            if len(run) > 1 and (first != code or not run[1]['text'][:1].isupper()):
                continue
            word = run.pop(0)
            if word['confidence'] >= .43:
                yield dict(word, text=code, panel=panel['id'])
        if not run:
            continue
        text = ' '.join(w['text'] for w in run)
        confidence = min(w['confidence'] for w in run)
        if (confidence < .62 or len(text) < 3 or len(text) > 48 or _TITLE.search(text)
                or _LEGEND.match(text) or text.lower() in {'north', 'east', 'west', 'south', 'scale', 'feet'}
                or not all(re.fullmatch(r"[^\W\d_][\w’'\-]*", w['text']) and
                           (w['text'][0].isupper() or w['text'] in {'of', 'the', 'and', 'to', 'de'})
                           for w in run) or not text[0].isupper()):
            continue
        box = run[0]['box']
        for word in run[1:]:
            box = _join(box, word['box'])
        yield dict(text=text, box=box, confidence=confidence, panel=panel['id'], method=run[0]['method'])


def _retry(image, box, mode, diagnostics):
    from .extract import ocr
    crop = ImageOps.autocontrast(image.crop(box))
    # Remove long horizontal and vertical rulings so the dense OCR mode sees isolated type.
    if mode == 6:
        a = np.asarray(crop).copy()
        ink = a < 128
        a[ink.mean(axis=1) > .62, :] = 255
        a[:, ink.mean(axis=0) > .62] = 255
        crop = Image.fromarray(a)
    try:
        extra = ocr(crop, psm=mode)
    except (RuntimeError, OSError) as error:
        diagnostics.append(f'Panel OCR psm={mode} unavailable ({type(error).__name__})')
        return []
    diagnostics.append(f'Panel OCR psm={mode} at {box} returned {len(extra)} words')
    for word in extra:
        word['box'] = [v+box[i%2] for i, v in enumerate(word['box'])]
        word['method'] = f'ocr-psm{mode}'
    return extra


def _crossing_lines(lines, box):
    # Clip neither the selectable line nor its OCR copy into isolated map tokens.
    x, y, r, b = box
    for line in lines:
        bounds = line['box']
        if (line.get('method', 'native') == 'native' and _overlap(bounds, box) and
                (bounds[0] < x or bounds[1] < y or bounds[2] > r or bounds[3] > b)):
            yield bounds


def _interior(box):
    x, y, r, b = box
    dx, dy = (r-x)//10, (b-y)//10
    return [x+dx, y+dy, r-dx, b-dy]


def detect(page):
    result = dict(panels=[], labels=[], legends=[], captions=[], diagnostics=[])
    image = None
    if page['image']:
        with Image.open(page['image']) as src:
            image = src.convert('L')
    panels = result['panels'] = _panels(page, image)
    if not panels:
        return result
    reserved = _context(page['lines'], panels, result)
    for panel in panels:
        box = panel['box']
        words = [w for w in page['words'] if _inside(w['box'], box)]
        excluded = reserved + list(_crossing_lines(page['lines'], box))
        labels = list(_labels(words, panel, excluded))
        embedded = any(_overlap(box, b) > .8 for b in page['images'])
        if embedded and not labels:
            result['diagnostics'].append(f"{panel['id']} embedded art has no native marker")
        if labels:
            panel['kind'] = 'map'
            result['labels'].extend(labels)
        else:
            result['diagnostics'].append(f"{panel['id']} has no supported label")
    return result
