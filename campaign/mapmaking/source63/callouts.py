"""Read isolated leader strokes without consuming the accompanying prose."""
from collections import defaultdict
from math import dist, hypot

from .match import _heading, _inside


def _chains(segments, tolerance=2):
    # Walk isolated lines and polylines. Frames have no terminals, grids fork.
    # PDFs can draw the same stroke twice with a slightly offset outline.
    vertices = {}

    def snap(point):
        x, y = point
        if point not in vertices:
            candidates = (vertices[(u, v)] for u in range(x-tolerance, x+tolerance+1)
                          for v in range(y-tolerance, y+tolerance+1) if (u, v) in vertices)
            match = min(candidates, key=lambda q: dist(point, q), default=None)
            if match is not None:
                return match
            vertices[point] = point
        return point

    edges = defaultdict(set)
    for segment in segments:
        x, y, u, v = map(round, segment)
        a, b = snap((x, y)), snap((u, v))
        if a != b:
            edges[a].add(b)
            edges[b].add(a)
    for start, neighbors in edges.items():
        if len(neighbors) != 1:
            continue
        path = [start]
        while neighbors and len(path) <= 8:
            if len(neighbors) != 1:
                break
            point = next(iter(neighbors))
            neighbors = edges[point] - {path[-1]}
            path.append(point)
        if not neighbors and start < path[-1]:
            yield path


def _gap(point, box):
    x, y = point
    l, t, r, b = box
    return hypot(max(l-x, x-r, 0), max(t-y, y-b, 0))


def _raster(page, headings):
    """Look for detached, thin, straight components only near a text endpoint."""
    import numpy as np
    from PIL import Image

    with Image.open(page["image"]) as im:
        ink = np.asarray(im.convert("L")) < 140
    rows, cols = ink.shape
    for entry in page["lines"]:
        l, t, r, b = entry["box"]
        ink[max(0, t):b, max(0, l):r] = False
    limit = 5 * max(rows, cols)
    for _, line in headings:
        l, t, r, b = line["box"]
        pad = b - t
        x0, y0 = max(0, l-pad), max(0, t-pad)
        for dy, dx in np.argwhere(ink[y0:b+pad, x0:r+pad]):
            start = (int(dx)+x0, int(dy)+y0)
            if not ink[start[1], start[0]]:
                continue
            todo = [start]
            ink[start[1], start[0]] = False
            for x, y in todo:
                if len(todo) > limit:
                    return  # Attached to dense artwork. Never trace partial strokes.
                for u in range(max(0, x-1), min(cols, x+2)):
                    for v in range(max(0, y-1), min(rows, y+2)):
                        if ink[v, u]:
                            ink[v, u] = False
                            todo.append((u, v))
            if len(todo) < 2 * pad:
                continue
            a = min(todo, key=lambda p: _gap(p, line["box"]))
            z = max(todo, key=lambda p: dist(p, a))
            length = dist(a, z)
            if length and all(abs((x-a[0])*(z[1]-a[1]) - (y-a[1])*(z[0]-a[0]))
                              <= length*max(2, pad*.2) for x, y in todo):
                yield [a, z]


def _bold(line):
    return line.get("method") == "native" and bool(
        line.get("boldPrefix", line.get("bold")) or line.get("ruledTitle"))


def _rule_titles(lines, segments):
    # Column rules can double as the first leg of a map leader, above a
    # short heading. Require a consistent left alignment and a longer rule.
    # A framed paragraph has a top edge, even when it has no title.
    vertical = {(x, min(y,v)) for x,y,u,v in segments if x == u and y != v}
    rules = [(min(x,u), y, max(x,u)) for x,y,u,v in segments
             if abs(y-v) <= 1 and abs(x-u) > 0
             and not ((x,y) in vertical and (u,v) in vertical)]
    for line in lines:
        l,t,r,b = line['box']
        h = b-t
        if (line.get('method') == 'native' and len(line['text'].split()) <= 9
                and not line['text'].endswith(('.', '!', '?'))
                and any(abs(x-l) < .6*h and 0 <= t-y < .8*h and u-r >= h for x,y,u in rules)):
            line['ruledTitle'] = True


def _parts(line):
    text = line["text"].strip()
    prefix = line.get("boldPrefix", "")
    if prefix and prefix[0].isupper() and len(prefix.split()) <= 10:
        heading = prefix.rstrip(".,:–— ")
        inline = text[len(prefix):].lstrip(" .,:–—")
        if heading:
            key, title, start = _heading(heading, set()) or (heading, heading, "")
            return key, title, " ".join(filter(None, (start, inline)))
    parsed = _heading(text.strip("“”‘’\"'").strip(), set())
    return parsed or ((text, text, "") if line.get('ruledTitle') else None)


def _continued_emphasis(line, lines):
    """A bold expression wrapped mid-sentence is not a new heading."""
    if not line.get('boldPrefix'):
        return False
    x, y, r, b = line['box']
    for prev in lines:
        l, t, u, v = prev['box']
        if (prev.get('endsBold') and not prev['text'].endswith(('.', ':', '!', '?'))
                and 0 <= y-v < b-y and (abs(l-x) < b-y or abs(r-u) < b-y)):
            return True
    return False


def _paragraph(heading, lines):
    """Collect successive native lines below a title in its own column."""
    boxes = [heading["box"]]
    if not _bold(heading):
        return boxes
    left, _, right, top = heading["box"]
    for line in lines:
        l, t, r, b = line["box"]
        if t < top - .25 * (b-t) or line.get("method") != "native":
            continue
        h = max(1, b-t, boxes[-1][3]-boxes[-1][1])
        if t > top + 1.6*h:
            break
        aligned = abs(left-l) <= 1.6*h or abs(right-r) <= h
        centered = abs((l+r)-(left+right)) <= 2*h
        if not (aligned or centered) or r <= left or l >= right:
            continue
        if _bold(line):
            break
        boxes.append(line["box"])
        left, right, top = l, r, b
    return boxes


def _paragraph_lines(page):
    """Rejoin justified fragments within a column before locating a leader."""
    rows = []
    for line in page['lines']:
        x,y,r,b = line['box']
        if rows and line.get('method') == 'native' and not line.get('bold'):
            prev = rows[-1]
            l,t,u,v = prev['box']
            size = line.get('size', b-y)
            if (prev.get('method') == 'native' and not prev.get('bold')
                    and abs(size - prev.get('size', size)) < 1
                    and min(v,b)-max(t,y) > .45*min(b-y,v-t)
                    and 0 <= x-u <= size*1.65):
                rows[-1] = dict(prev, text=prev['text']+' '+line['text'],
                                box=[l,min(y,t),r,max(b,v)])
                continue
        rows.append(line)
    return rows


def annotate(page):
    """Add map-side labels. Keep the heading itself available to match()."""
    panels = page.get("panels", [])
    if not panels:
        return page
    page['lines'] = _paragraph_lines(page)
    _rule_titles(page['lines'], page.get('segments', []))
    lines = sorted(page["lines"], key=lambda item: item["box"][1])
    # Embedded drawings often include white margins behind the text columns.
    # A word in a full paragraph is not an annotation on the art.
    paragraphs = []
    for line in lines:
        if _bold(line):
            group = _paragraph(line, lines)
            if len(group) >= 2:
                paragraphs.extend(group)
    page['labels'] = [l for l in page.get('labels', [])
                      if not any(_inside(l['box'], rect) for rect in paragraphs)]
    excluded = [e["box"] for group in ("legends", "captions", "labels")
                for e in page.get(group, [])]
    headings = []
    blocks = []
    for line in lines:
        text = line["text"].strip().strip("“”‘’\"'").strip()
        parsed = _parts(line)
        if not parsed and _bold(line) and 0 < len(text.split()) <= 10 and not text.endswith("."):
            parsed = (text, text, "")
        if not parsed or any(_inside(line["box"], box) for box in excluded):
            continue
        block = _paragraph(line, lines)
        if _continued_emphasis(line, lines):
            page.setdefault('diagnostics', []).append(f"wrapped emphasis at {line['box']}")
            continue
        if len(block) == 1 and line.get('boldPrefix') and text.endswith('.') and not parsed[2]:
            # An isolated sentence in bold is often an instruction within
            # the preceding paragraph. It cannot supply descriptive prose.
            continue
        if len(block) == 1 and any(_inside(line["box"], p["box"]) for p in panels):
            continue
        headings.append((parsed, line))
        blocks.append(block)
    if not headings:
        return page
    segments = page.get("segments")
    if segments:
        paths = _chains(segments, max(2,min(6,round(max(page.get('width',0),page.get('height',0))*.002))))
    elif page.get("image"):
        paths = _raster(page, headings)
    else:
        return page
    proposals = defaultdict(list)
    for path in paths:
        for points in (path, path[::-1]):
            start, tip = points[0], points[-1]
            if len(points) > 2 and abs(start[1]-points[1][1]) <= 1:
                # Strip the column-width header stroke for angle checks,
                # preserving the whole stroke in the evidence.
                column = min(start, points[1])
                ruled = [i for i, (_, line) in enumerate(headings)
                         if line.get('ruledTitle') and _gap(column,line['box']) <
                         line['box'][3]-line['box'][1]]
                if ruled:
                    start = column
                    stroke = points[1:]
                else:
                    stroke = points
            else:
                ruled = []
                stroke = points
            targets = [p for p in panels if not _gap(tip, p["box"])]
            if len(targets) != 1:
                continue
            panel = targets[0]
            nearby = []
            interior = any(not _gap(start, p["box"]) for p in panels)
            for i, block in enumerate(blocks):
                if ruled and i not in ruled:
                    continue
                if interior and len(block) == 1:
                    continue
                box = min(block, key=lambda b: _gap(start, b))
                height = max(1, box[3]-box[1])
                gap = _gap(start, box)
                if gap <= (1.75 if len(block) > 1 else 1.25)*height:
                    nearby.append((gap, i, height))
            if not nearby:
                continue
            nearby.sort()
            gap, i, h = nearby[0]
            if len(nearby) > 1 and nearby[1][0] - gap < .25*h:
                continue
            # With overlaid text, neither end may be mistaken for the target
            # if both are anchored to a paragraph.
            if interior and any(_gap(tip, box) <= h for block in blocks for box in block):
                continue
            l, t, r, b = panel["box"]
            x, y = tip
            if min(x-l, y-t, r-x, b-y) < .5*h or dist(start, tip) < 2*h:
                continue
            if sum(map(dist, stroke, stroke[1:])) > 1.55*dist(stroke[0], tip):
                continue
            # Long axis-aligned rules spanning the bulk of the art are suspect.
            if ((abs(start[1]-y) <= 1 and abs(start[0]-x) > .85*(r-l)) or
                    (abs(start[0]-x) <= 1 and abs(start[1]-y) > .85*(b-t))):
                continue
            (key, title, inline), line = headings[i]
            if len(points) == 2 and abs(start[1]-tip[1]) <= 1:
                # A heading's own overline can extend into a nearby figure.
                # It only points to that figure if another stroke departs it.
                left, top, right, bottom = line['box']
                if (0 <= top-start[1] < bottom-top and min(start[0],tip[0]) <= left+h
                        and max(start[0],tip[0]) >= right-h):
                    continue
            radius = max(1, round(h*.25))
            proposals[i].append(dict(
                text=key, panel=panel["id"], method="leader",
                box=[max(l, x-radius), max(t, y-radius), min(r, x+radius), min(b, y+radius)],
                confidence=.9 if segments else .72,
                leader=dict(source="vector" if segments else "raster",
                            heading=line["text"], title=title, inline=inline,
                            box=line["box"], lines=blocks[i],
                            points=list(map(list, points)))))
    labels = page.setdefault("labels", [])
    for options in proposals.values():
        if len(options) == 1 and options[0] not in labels:
            labels.append(options[0])
    return page
