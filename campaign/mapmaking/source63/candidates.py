"""Independent, page-local marker proposals. No recognition or description lookup."""
from collections import Counter

import cv2
import numpy as np
from PIL import Image

from .conventions import _masks
from .detect import _overlap
from .glyphs import _clusters


def _inks(rgb):
    yield from _masks(rgb)
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    background = cv2.blur(gray, (23, 23))
    for name, a, b in (('local-dark', background, gray), ('local-light', gray, background)):
        yield name, (cv2.subtract(a, b) >= 14).astype(np.uint8)


def _components(mask):
    stats = cv2.connectedComponentsWithStats(mask)[2][1:]
    x, y, w, h, area = stats.T
    ok = ((h >= 8) & (h <= 180) & (w >= .13*h) & (w <= 2.5*h)
          & (area >= .10*w*h) & (area <= .90*w*h))
    stats = stats[ok]
    if len(stats) > 1800:
        stats = stats[stats[:, 3].argsort()[-1800:]]
    shapes, rings = [], []
    for x, y, w, h, area in stats.tolist():
        if h >= 16 and .82*h <= w <= 1.19*h:
            contours = cv2.findContours(mask[y:y+h, x:x+w], cv2.RETR_EXTERNAL,
                                        cv2.CHAIN_APPROX_SIMPLE)[0]
            edge = max(contours, key=cv2.contourArea)
            size = cv2.contourArea(edge)
            if size > .63*w*h and 4*np.pi*size > .78*cv2.arcLength(edge, True)**2:
                rings.append((x+w/2, y+h/2, h))
                continue
        if area >= .14*w*h:
            shapes.append((x, y, x+w, y+h))
    # Round a fractional inter-digit gap outwards at pixel resolution.
    for l, y, r, b in _clusters([(l, y, r+1, b) for l, y, r, b in shapes]):
        box = (l, y, r-1, b)
        x, y, r, b = box
        h = b-y
        ring = any(.20*d <= h <= .75*d and abs(x+r-2*u) < .27*d
                   and abs(y+b-2*v) < .27*d for u, v, d in rings)
        patch = mask[y:b, x:r]
        pad = max(2, round(.32*h))
        outer = mask[max(0, y-pad):b+pad, max(0, x-pad):r+pad]
        noise = (int(outer.sum()) - int(patch.sum())) / h**2
        if ring or noise <= .13:
            yield box, ring, noise, patch


def _rank(rgb, origin, panel, excluded):
    left, top = origin
    for ink, mask in _inks(rgb):
        group = []
        for (x, y, r, b), ring, noise, patch in _components(mask):
            if ink.startswith('local'):
                # Reject halos created by the background filter. Ink must
                # contrast with the immediate surround in the same direction.
                gray = cv2.cvtColor(rgb[max(0,y-2):b+2, max(0,x-2):r+2], cv2.COLOR_RGB2GRAY)
                edge = np.concatenate((gray[0], gray[-1], gray[:,0], gray[:,-1]))
                core = gray[min(y,2):min(y,2)+b-y, min(x,2):min(x,2)+r-x]
                contrast = float(np.median(core[patch != 0])) - float(np.median(edge))
                if contrast * (1 if ink.endswith('light') else -1) < 10:
                    continue
                if noise > .13:
                    continue
                ring = False
            box = [left+x, top+y, left+r, top+b]
            if any(l*2 <= box[0]+box[2] < u*2 and t*2 <= box[1]+box[3] < v*2
                   for l, t, u, v in excluded):
                continue
            h = b-y
            score = .51 + .12*min(1, h/24)
            score += .25 if ring else -.85*noise
            score += .12 if ink.startswith('hue') else -.04 if ink.startswith('local') else 0
            style = ink + (':ring' if ring else ':plain')
            group.append((box, style, score, h, (r-x)/h, patch))
        # Match small normalized foreground templates at comparable scale. Keep
        # each source position, and never copy a reading between similar marks.
        group.sort(key=lambda row: -row[2])
        group = group[:400]
        if not group:
            continue
        tiles = np.stack([cv2.resize(row[-1].astype(np.float32), (16, 16),
                                     interpolation=cv2.INTER_AREA).ravel() for row in group])
        tiles -= tiles.mean(axis=1, keepdims=True)
        tiles /= np.maximum(.001, np.linalg.norm(tiles, axis=1, keepdims=True))
        similarity = cv2.gemm(tiles, tiles, 1, None, 0, flags=cv2.GEMM_2_T)
        np.fill_diagonal(similarity, 0)
        sizes = Counter(row[3] for row in group)
        for i, (box, style, score, h, aspect, _) in enumerate(group):
            if any(abs(group[j][3]-h) <= .18*h and abs(group[j][4]-aspect) <= .15
                   for j in np.flatnonzero(similarity[i] >= .83)):
                score += .13
                style += ':repeat'
            score += .025*min(4, sum(sizes[h+k] for k in (-1, 0, 1))-1)
            yield dict(box=box, panel=panel, style=style, quality=round(min(1., score), 4))


def find(page):
    """Return up to 160 ranked, nonduplicated tight crops in page coordinates."""
    if not page.get('image') or not page.get('panels'):
        return []
    excluded = [line['box'] for line in page.get('lines', [])
                if line.get('role') in ('prose', 'caption', 'heading', 'table')
                or len(line.get('text', '').strip()) >= 16]
    rows = []
    with Image.open(page['image']) as image:
        for panel in page['panels']:
            x, y, r, b = map(int, panel['box'])
            x, y = max(0, x), max(0, y)
            r, b = min(image.width, r), min(image.height, b)
            if min(r-x, b-y) < 8:
                continue
            rgb = np.asarray(image.crop((x, y, r, b)).convert('RGB'))
            rows.extend(_rank(rgb, (x, y), panel['id'], excluded))
    result = []
    for row in sorted(rows, key=lambda item: -item['quality']):
        if any(_overlap(row['box'], prior['box']) > .5 for prior in result):
            continue
        result.append(row)
        if len(result) == 160:
            break
    return result
