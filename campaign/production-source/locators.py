"""Locate review cues in the same rendered source as the offline layout audit.

This is an authoring aid only. The output is private. Coordinates in each
line box are page points from top left. No coordinate authorizes a game rule.
"""
from bisect import bisect_left
from hashlib import sha256
from math import floor, ceil
from pathlib import Path
from tempfile import NamedTemporaryFile
import os
import re

import pypdfium2 as pdf
import pypdfium2.raw as raw
import guide as g
from audit_layout import clean

PINS = {
    'citations': '3b457ca61c300eceff7e60fc6b592b44464d03f69fc515323ed6874de39c8dde',
    'layout': '850c4e98b1b129cf2ae1bcdbe902f06fbef54cd63dcb1bd15c31155e2b659cdc',
}
require = g.require


def inputs():
    g.src.ensure_private(g.WORK, True)
    stored = {}
    for k, pin in PINS.items():
        p = g.WORK / (k + '.json')
        g.src.ensure_private(p)
        require(g.digest(p) == pin)
        stored[k] = g.read(p)
    citations, layout = stored['citations'], stored['layout']
    require(layout['revision'] == citations['revision'] and layout['authority'] == 'review-only')
    enabled = {k:v for k,v in citations['units'].items() if v['status'] == 'review-only'}
    require(len(enabled) == len(layout['units']) == 237 and set(enabled) == {r['unit'] for r in layout['units']})
    path = Path(g.read(g.SOURCE / 'manifest.json')['sources'][0]['locator'])
    require(g.digest(path) == layout['source'])
    return enabled, layout, path


def spans(u):
    require(u['status'] == 'review-only' and u['approval'] == 'withheld')
    result = []
    for t in u['checks']:
        i = t['offset']
        require(t['reviewed'] and u['text'].startswith(t['cue'], i))
        result.append((i, i+len(t['cue']), 'check'))
    for kind, expr in g.MARKERS.items():
        hits = list(re.finditer(expr, u['text'], re.I))
        require([m.start() for m in hits] == u['markers'][kind])
        result.extend((m.start(), m.end(), kind) for m in hits)
    require(len(set(result)) == len(result))
    return sorted(result)


def correspondence(source, bounded, glyphs, disputes):
    # Use the two previously inspected layers' exact equal runs. Never search
    # for a short marker by name or assume that two adjacent columns agree.
    a, left = clean(source)
    b, right = clean(bounded)
    c, physical = clean(glyphs)
    require(c == b)
    mapping = {}
    i = j = 0
    for gap in [*disputes, dict(source=[len(source)]*2, comparison=[len(bounded)]*2)]:
        start, end = [bisect_left(left, p) for p in gap['source']]
        other, resume = [bisect_left(right, p) for p in gap['comparison']]
        require(i <= start <= end <= len(a) and j <= other <= resume <= len(b))
        require(a[i:start] == b[j:other])
        mapping.update(zip(range(i, start), range(j, other)))
        i, j = end, resume
    def lookup(first, last):
        x, y = bisect_left(left, first), bisect_left(left, last)
        require(0 <= first < last <= len(source) and x < y)
        # A zero-width insertion at the first letter can change the meaning
        # of the following clause. Keep the whole marker in the hold queue.
        if any(a < last and (first < b or first == a == b)
               for a,b in (v['source'] for v in disputes)):
            return []
        for n in range(x, y):
            if n not in mapping or mapping[n] != mapping[x]+n-x:
                return []
        return [physical[mapping[n]] for n in range(x, y)]
    return lookup


def boxes(page, text, indices):
    width, height = page.get_size()
    rows = []
    for i in indices:
        l, b, r, t = text.get_charbox(i)
        x0, x1 = max(0, floor(l)), min(ceil(width), ceil(r))
        y0, y1 = max(0, floor(height-t)), min(ceil(height), ceil(height-b))
        if x0 >= x1 or y0 >= y1:
            return []
        if rows:
            a, c, d, e = rows[-1]
            if x0 >= a-2 and x0 <= d+18 and abs(y0+y1-c-e) <= max(e-c,y1-y0):
                rows[-1] = [min(a,x0), min(c,y0), max(d,x1), max(e,y1)]
                continue
        rows.append([x0,y0,x1,y1])
    return rows


def locate(page, unit, row, targets):
    require(row['source'] == unit['pin'] and row['pdf'] == unit['pdf'] and row['unit'] == unit['id'])
    text = page.get_textpage()
    try:
        bounded = text.get_text_bounded()
        require(sha256(bounded.encode()).hexdigest() == row['comparison'])
        glyphs = ''.join(chr(raw.FPDFText_GetUnicode(text,i)) for i in range(text.count_chars()))
        lookup = correspondence(unit['text'], bounded, glyphs, row['disagreements'])
        raster = page.render(scale=.5)
        try:
            image = raster.to_pil().convert('L')
        finally:
            raster.close()
        require(sha256(image.tobytes()).hexdigest() == row['raster']['pin'])
        original = page.render(scale=1)
        try:
            control = original.to_pil().convert('L')
        finally:
            original.close()
        positions = []
        for start, end, kind in targets:
            indices = lookup(start,end)
            bounds = boxes(page, text, indices)
            line_pins = []
            for l,t,r,b in bounds:
                crop = image.crop((l//2,t//2,min(image.width,(r+1)//2),min(image.height,(b+1)//2)))
                low, high = crop.getextrema()
                minimum, maximum = control.crop((l,t,r,b)).getextrema()
                if high - low < 10 or maximum - minimum < 10:
                    line_pins = []
                    break
                line_pins.append(sha256(crop.tobytes()).hexdigest())
            found = bool(line_pins)
            positions.append(dict(offset=start, end=end, kind=kind, lines=bounds,
                             images=line_pins, glyphs=indices,
                             status='located' if found else 'disputed' if not indices else 'review-image'))
        return dict(unit=unit['id'], pdf=unit['pdf'], pin=unit['pin'], spots=positions)
    finally:
        text.close()


def prepare():
    data, layout, path = inputs()
    pages = []
    with pdf.PdfDocument(path) as doc:
        for row in layout['units']:
            unit = data[row['unit']]
            targets = spans(unit)
            if not targets:
                continue
            page = doc[unit['pdf']-1]
            try:
                pages.append(locate(page, unit, row, targets))
            finally:
                page.close()
    return dict(format=1, revision=layout['revision'], pins=PINS.copy(), authority='review-only',
                coordinates='top-left-page-points', pages=pages)


def publish(record):
    # New output only. Never replace a prior evidence packet on a changed input.
    out = g.WORK / 'locators.json'
    if not out.exists():
        with NamedTemporaryFile(dir=g.WORK, delete=False) as pending:
            try:
                pending.write(g.encode(record))
                pending.flush()
                os.fsync(pending.fileno())
                os.link(pending.name, out)
            finally:
                Path(pending.name).unlink(missing_ok=True)
    g.src.ensure_private(out)
    require(g.read(out) == record)
