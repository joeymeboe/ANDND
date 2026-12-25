"""Rectangular batches for reviewing registered terrain, never for movement.

Use a pinned room_seams36 scope. Keep each window whole so prior indices,
ten-foot subdivisions and measurement tolerances remain identifiable.
"""
from collections import Counter
from functools import lru_cache
from .panel_review31 import check


def _box(indices, boxes):
    return tuple(op(boxes[i][k] for i in indices)
                 for k, op in enumerate((min, min, max, max)))


def _area(box):
    x, y, end, bottom = box
    return (end - x) * (bottom - y)


def _partition(component, boxes, lengths):
    """Minimize crop count, then the number of sides between crops."""
    x0, y0, x1, y1 = _box(component, boxes)
    if (max(x1-x0, y1-y0) <= 512 and
            sum(_area(boxes[k]) for k in component) == (x1-x0)*(y1-y0)):
        return (tuple(component),)
    # Every gap-free rectangle has a window at its top left and bottom right.
    # Nonoverlap is checked by the caller before any area comparison.
    options = {i: [] for i in component}
    for i in component:
        x, y = boxes[i][:2]
        for j in component:
            u, v = boxes[j][2:]
            if not (x < u <= x + 512 and y < v <= y + 512):
                continue
            group = tuple(k for k in component
                          if x <= boxes[k][0] and y <= boxes[k][1]
                          and u >= boxes[k][2] and v >= boxes[k][3])
            if sum(_area(boxes[k]) for k in group) != (u - x) * (v - y):
                continue
            inside = sum(n for (a, b), n in lengths.items() if a in group and b in group)
            for k in group:
                options[k].append((group, inside))

    @lru_cache(maxsize=None)
    def best(rest):
        if not rest:
            return 0, 0, ()
        choices = []
        for selected, internal in options[min(rest)]:
            if rest.issuperset(selected):
                n, cost, tail = best(rest.difference(selected))
                choices.append((n + 1, cost - internal, (selected,) + tail))
        return min(choices)
    return best(frozenset(component))[2]


def review(scope):
    """Prepare only the covered parts of a single registered parent."""
    check(scope['permissions'] == scope['seams'] == scope['landings'] == [])
    check(scope['surveyed'] is False and 0 <= scope['maxSpread'] <= 3 + 1e-9)
    windows = scope['windows']
    check(type(windows) is list and windows)
    owners, boxes, sections = {}, [], set()
    for i, window in enumerate(windows):
        x, y = window['first']
        w, h = window['extent']
        k = window['section']
        check(all(type(n) is int for n in (x, y, w, h, k)))
        check(x >= 0 and y >= 0 and 3 <= w <= 16 and 3 <= h <= 16)
        check(0 <= k < len(scope['sections']))
        sections.add(k)
        source = scope['sections'][k]
        f = source['frame']
        check(all(f[s] == scope['sections'][0]['frame'][s] for s in ('feet', 'north', 'level')))
        check(f['feet'] in (5, 10) and 0 <= f['residual'] <= 3)
        m = f['feet'] // 5
        a, b, c, d = source['cut']
        check(all(n % m == 0 for n in (x, y, w, h)))
        check(m*a <= x < x+w <= m*b and m*c <= y < y+h <= m*d)
        boxes.append((x, y, x+w, y+h))
        for q in range(w):
            for r in range(h):
                cell = x+q, y+r
                check(cell not in owners)
                owners[cell] = (i, q, r)
    check(sections == set(range(len(scope['sections']))))
    for i, section in enumerate(scope['sections']):
        a, b, c, d = section['cut']
        check(sum(_area(boxes[j]) for j, w in enumerate(windows) if w['section'] == i)
              == (b-a)*(d-c)*m*m)
    # Rebuild all local sides to detect stale, spurious, lost or duplicate entries.
    edges, adj, lengths = set(), [set() for _ in windows], Counter()
    for (x, y), src in owners.items():
        for p in ((x+1, y), (x, y+1)):
            dst = owners.get(p)
            if dst is None or src[0] == dst[0]:
                continue
            a, b = src[0], dst[0]
            edges.add(src + dst)
            adj[a].add(b)
            adj[b].add(a)
            lengths[tuple(sorted((a, b)))] += 1
    saved = scope['comparisons']
    check(all(type(n) is int for side in saved for n in side))
    check(len(edges) == len(saved) and edges == {tuple(row) for row in saved})
    totals = scope['summary']
    check(totals['positions'] == len(owners) and totals['windows'] == len(windows))
    check(totals['sides'] == len(edges) and totals['pairs'] == len(lengths))
    left, crops, index, groups = set(range(len(windows))), [], {}, []
    while left:
        part, todo = set(), [min(left)]
        while todo:
            i = todo.pop()
            if i in left:
                part.add(i)
                left.remove(i)
                todo.extend(adj[i])
        component = sorted(part)
        bounds = _box(component, boxes)
        missing = _area(bounds) - sum(_area(boxes[i]) for i in component)
        groups.append(dict(windows=component, omitted=missing))
        for selected in _partition(component, boxes, lengths):
            x, y, u, v = _box(selected, boxes)
            check(_area((x,y,u,v)) == sum(_area(boxes[i]) for i in selected))
            for i in selected:
                check(i not in index)
                index[i] = len(crops)
            crops.append(dict(component=len(groups)-1, windows=list(selected),
                              first=[x,y], extent=[u-x,v-y]))
    check(len(index) == len(windows))
    cuts = [k for k, side in enumerate(saved) if index[side[0]] != index[side[3]]]
    return dict(components=groups, crops=crops, separateSides=cuts, permissions=[],
                terrain=None, movement=None, arrival=None, chart=None)


def border_views(scope, plan):
    """Identify overlapping inspection strips, leaving the crop owners intact.

    Each strip covers both sides to a depth of two positions. Short contacts
    stay withheld when the shared length is below the engine's minimum.
    """
    check(plan == review(scope))
    windows = scope['windows']
    crops = plan['crops']
    owner = {k:i for i,crop in enumerate(crops) for k in crop['windows']}
    pairs = {}
    for k in plan['separateSides']:
        i, q, r, j, u, v = scope['comparisons'][k]
        p = [windows[i]['first'][0]+q, windows[i]['first'][1]+r]
        t = [windows[j]['first'][0]+u, windows[j]['first'][1]+v]
        axis = 0 if t[0] != p[0] else 1
        check(t[axis] == p[axis]+1 and p[1-axis] == t[1-axis])
        key = owner[i], owner[j], axis, t[axis]
        contact = pairs.setdefault(key, {})
        check(p[1-axis] not in contact)
        contact[p[1-axis]] = k
    views, held = [], []
    for (i,j,axis,cut), contact in sorted(pairs.items()):
        a,b = crops[i],crops[j]
        check(a['component'] == b['component'] and i != j)
        other = 1-axis
        check(a['first'][axis]+a['extent'][axis] == cut == b['first'][axis])
        low = max(c['first'][other] for c in (a,b))
        high = min(c['first'][other]+c['extent'][other] for c in (a,b))
        check(set(contact) == set(range(low,high)))
        indices = [contact[q] for q in range(low,high)]
        if high-low < 3:
            held.extend(indices)
            continue
        start, size = [0,0], [0,0]
        start[axis], size[axis] = cut-2,4
        start[other], size[other] = low,high-low
        m = scope['sections'][0]['frame']['feet']//5
        check(all(n%m == 0 for n in start+size))
        views.append(dict(crops=[i,j], first=start, extent=size, sides=indices))
    check(sorted(held+[k for view in views for k in view['sides']]) == plan['separateSides'])
    return dict(views=views, held=sorted(held), permissions=[], movement=None, terrain=None)
