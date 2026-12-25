"""Local, bounded numeric OCR on outlined or solid lettering in busy map art."""
import ctypes as c
from collections import Counter
from functools import lru_cache
from io import BytesIO

import numpy as np
from PIL import Image, ImageDraw, ImageOps

from .extract import ocr


@lru_cache(maxsize=1)
def _lept():
    # Same local component library as the OCR engine. Keep its objects opaque.
    lib = c.CDLL('/run/host/usr/lib64/libleptonica.so.6')
    ptr, num = c.c_void_p, c.c_int
    for name, result, args in (
        ('pixReadMemPng', ptr, [c.c_char_p, c.c_size_t]),
        ('pixConnCompBB', ptr, [ptr, num]),
        ('boxaGetCount', num, [ptr]),
        ('boxaGetBoxGeometry', num, [ptr, num] + [c.POINTER(num)]*4),
        ('boxaDestroy', None, [c.POINTER(ptr)]),
        ('pixDestroy', None, [c.POINTER(ptr)]),
    ):
        function = getattr(lib, name)
        function.argtypes, function.restype = args, result
    return lib


def _components(mask):
    """Bound black connected components in a one-bit image."""
    lib = _lept()
    stream = BytesIO()
    mask.save(stream, 'PNG', compress_level=1)
    data = stream.getvalue()
    pix = c.c_void_p(lib.pixReadMemPng(data, len(data)))
    if not pix:
        raise RuntimeError('could not load glyph mask')
    boxes = c.c_void_p()
    try:
        boxes.value = lib.pixConnCompBB(pix, 8)
        if not boxes:
            raise RuntimeError('could not bound glyph components')
        values = [c.c_int() for _ in range(4)]
        for i in range(lib.boxaGetCount(boxes)):
            if not lib.boxaGetBoxGeometry(boxes, i, *values):
                yield tuple(v.value for v in values)
    finally:
        lib.boxaDestroy(c.byref(boxes))
        lib.pixDestroy(c.byref(pix))


def _candidates(gray, light):
    # White fill is often isolated even when black outlines touch hatching.
    mask = gray.point([0 if (v >= 168 if light else v < 116) else 255 for v in range(256)], '1')
    ink = ~np.asarray(mask)
    pixels = np.asarray(gray)
    tallest = min(180, max(48, max(gray.size)//9))
    for x, y, w, h in _components(mask):
        if not (9 <= h <= tallest and .13*h <= w <= 2.6*h):
            continue
        r, b = x+w, y+h
        if min(x, y, gray.width-r, gray.height-b) < 1:
            continue
        tile = ink[y:b, x:r]
        density = tile.mean()
        if not .14 <= density <= .87:
            continue
        # Reject plain rectangles, line fragments and weak texture.
        local = pixels[y-1:b+1, x-1:r+1]
        if int(local.max())-int(local.min()) < 130:
            continue
        if tile.sum(axis=1).max() < .55*w or tile.sum(axis=0).max() < .28*h:
            continue
        if light:
            # Check for a dark surround immediately along the white strokes.
            padded = np.pad(tile, 1)
            edge = (np.roll(padded, 1, 0) | np.roll(padded, -1, 0) |
                    np.roll(padded, 1, 1) | np.roll(padded, -1, 1)) & ~padded
            if local[edge].mean() > 110:
                continue
        yield x, y, r, b


def _clusters(boxes):
    # Combine neighboring digits on the same baseline before asking OCR.
    groups = []
    for x, y, r, b in sorted(boxes):
        height = b-y
        for index in range(len(groups)-1, -1, -1):
            left, top, right, bottom = groups[index]
            if (-.06*height <= x-right <= .36*height and
                    abs(top-y) <= .2*height and abs(bottom-b) <= .2*height):
                groups[index] = left, min(top, y), r, max(bottom, b)
                break
        else:
            groups.append((x, y, r, b))
    return [box for box in groups if box[2]-box[0] <= (box[3]-box[1])*2.7]


def _read(gray, bounds, light):
    # Remove strokes connected to the outside, including scenery visible between
    # a digit's arms. A one-pixel moat preserves components touching their box.
    x, y, r, b = bounds
    tile = gray.crop((x-1, y-1, r+1, b+1))
    if light:
        tile = ImageOps.invert(tile)
    mask = tile.point([0 if v < (88 if light else 116) else 255 for v in range(256)])
    exterior = ImageOps.expand(mask, border=1, fill=0)
    ImageDraw.floodfill(exterior, (0, 0), 128)
    tile = exterior.crop((2, 2, r-x+2, b-y+2)).point(lambda v: 255 if v else 0)
    scale = 54/tile.height
    tile = tile.resize((max(1, round(tile.width*scale)), 54), Image.Resampling.LANCZOS)
    tile = tile.point([0 if v < 130 else 255 for v in range(256)])
    padded = ImageOps.expand(tile, border=12, fill=255)
    readings = []
    for mode in (10, 8):
        words = ocr(padded, psm=mode, whitelist='0123456789')
        key = ''.join(word['text'] for word in words)
        if not (key.isdecimal() and 1 <= len(key) <= 3):
            continue
        if len(key) == 1 and tile.width > tile.height*1.12:
            continue
        confidence = min(word['confidence'] for word in words)
        if confidence >= .9 and not readings:
            return key, confidence
        readings.append((key, confidence))
    if len(readings) == 2 and readings[0][0] == readings[1][0]:
        best = max(readings, key=lambda item: item[1])
        if best[1] >= .75:
            return best
    return None


def numeric(image, box, diagnostics):
    """Find digit candidates. Callers must corroborate these against another source."""
    gray = image.crop(box).convert('L')
    results = []
    try:
        for light, kind in ((True, 'light'), (False, 'dark')):
            candidates = _clusters(list(_candidates(gray, light)))
            heights = Counter(b-y for _, y, _, b in candidates)
            # Repeated type sizes get priority over isolated marks in dense art.
            def rank(region):
                h = region[3]-region[1]
                return -sum(heights[h+d] for d in (-1, 0, 1)), -h
            tried = 0
            before = len(results)
            for bounds in sorted(candidates, key=rank):
                if tried >= 80:
                    break
                rect = [v+box[i%2] for i, v in enumerate(bounds)]
                if any(_same_mark(rect, known['box']) for known in results):
                    continue
                tried += 1
                reading = _read(gray, bounds, light)
                if reading:
                    text, confidence = reading
                    results.append(dict(text=text, confidence=confidence, box=rect,
                                        method=f'ocr-glyph-{kind}'))
            diagnostics.append(f'Glyph {kind} at {box}: {len(candidates)} clusters, '
                               f'{tried} tried, {len(results)-before} supported')
    except (OSError, RuntimeError) as error:
        diagnostics.append(f'Glyph OCR unavailable ({type(error).__name__})')
    return results


def _same_mark(a, b):
    width = max(0, min(a[2], b[2])-max(a[0], b[0]))
    height = max(0, min(a[3], b[3])-max(a[1], b[1]))
    return width*height > .65*min((r-x)*(bottom-y) for x, y, r, bottom in (a, b))
