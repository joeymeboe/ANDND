"""Index shared *survey* boundaries on one parent grid. Never infer travel."""
from collections import Counter
from itertools import product
from math import isfinite
from .panel_review31 import check
from .room_tiles import spans


def _pair(v):
    return type(v) is list and len(v) == 2 and all(type(x) is int for x in v)


def _distance(a, b):
    return max(abs(x-y) for x, y in zip(a, b, strict=True))


def review(sections):
    """Each section uses global printed line indices, with an exclusive end.

    Separate measured fits may share a boundary. No assumption of alignment
    is made between different levels, rasters or parent coordinates.
    """
    check(type(sections) is list and sections)
    owners, windows, sources, counts = {}, [], [], Counter()
    common = None
    for idx, section in enumerate(sections):
        check(set(section) == {'cut', 'frame', 'parts', 'positions', 'absolute'})
        cut, f, parts = (section[k] for k in ('cut', 'frame', 'parts'))
        check(type(cut) is list and len(cut) == 4 and all(type(n) is int for n in cut))
        a, b, c, d = cut
        check(0 <= a < b <= 512 and 0 <= c < d <= 512 and f['extent'] == [b-a, d-c])
        check(type(f['feet']) is int and f['feet'] in (5,10))
        # Two inherited, unsplit five-foot frames carry a historical limit
        # of four. Apply the stricter three-pixel residual even to those.
        check(f['tolerance'] == 3 or (f['tolerance'] == 4 and len(sections) == 1
              and f['feet'] == 5 and max(f['extent']) <= 16))
        check(0 <= f['residual'] <= 3 and f['north'] in ('up','right','down','left'))
        check(all(len(f[k]) == 2 and all(isfinite(v) for v in f[k]) for k in ('origin','pixelSize')))
        check(min(f['pixelSize']) > 0)
        group = (f['level'], f['feet'], f['north'])
        if common is None:
            common = group
        check(group == common)
        m = f['feet']//5
        w, h = f['extent']
        if m == 1:
            computed = [[u,v,r,s] for (u,v),(r,s) in product(spans(w),spans(h))]
            check(parts is None or parts == computed)
            parts = [dict(first=[u,r],end=[v,s],tile=i) for i,(u,v,r,s) in enumerate(computed)]
        check(type(parts) is list and parts)
        sources.append(dict(cut=cut, frame=f))
        local = {}
        tiles = set()
        for part in parts:
            start, end = part['first'], part['end']
            check(_pair(start) and _pair(end))
            x0,y0 = start
            x1,y1 = end
            check(0 <= x0 < x1 <= w and 0 <= y0 < y1 <= h)
            size = [(x1-x0)*m, (y1-y0)*m]
            check(all(3 <= n <= 16 for n in size))
            tile = part['tile']
            if m == 2:
                check(_pair(tile) and part['extent'] == size)
                check(_distance(part['nativeOrigin'], [o+t*p for o,t,p in zip(f['origin'], start, f['pixelSize'])]) < 1e-7)
                tile = tuple(tile)
            check(tile not in tiles)
            tiles.add(tile)
            offset = [(a+x0)*m, (c+y0)*m]
            window = len(windows)
            windows.append(dict(section=idx, tile=part['tile'], first=offset, extent=size))
            for u,v in product(range(size[0]),range(size[1])):
                key = (offset[0]+u, offset[1]+v)
                check(key not in owners)
                owners[key] = (window,u,v)
                local[key] = (part['tile'],[u,v])
        check(len(local) == m*m*w*h)
        positions = section['positions']
        check(type(section['absolute']) is bool)
        if positions is None:
            check(m == 1 and not section['absolute'])
            continue
        check(len(positions) == len(local))
        for p in positions:
            check(_pair(p['parent']) and _pair(p['offset']) and all(0 <= k < m for k in p['offset']))
            x,y = p['parent']
            if section['absolute']:
                x,y = x-a,y-c
            key = ((a+x)*m+p['offset'][0], (c+y)*m+p['offset'][1])
            check(local.pop(key,None) == (p['tile'],p['local']))
            pos = [o+(n+(q+.5)/m)*pitch for o,n,q,pitch in zip(f['origin'],(x,y),p['offset'],f['pixelSize'])]
            check(_distance(p['native'],pos) < 1e-7)
            counts['inheritedPositions'] += 1
        check(not local)

    def pixel(i, point):
        s = sources[windows[i]['section']]
        f = s['frame']
        return [origin+(n/m-start)*pitch for origin,n,start,pitch in
                zip(f['origin'],point,s['cut'][::2],f['pixelSize'])]

    # East and south enumerate each full side once. Diagonal contact and
    # incomplete samples are never a side. A boundary costs nothing by itself.
    comparisons, pairs, spread = [], set(), 0.
    for (q,r), (i,u,v) in sorted(owners.items()):
        check(windows[i]['first'] == [q-u,r-v])
        for dx,dy in ((1,0),(0,1)):
            other = owners.get((q+dx,r+dy))
            if other is None or other[0] == i:
                continue
            j,x,y = other
            check(windows[j]['first'] == [q+dx-x,r+dy-y])
            check((u+1 == windows[i]['extent'][0] and x == 0) if dx else
                  (v+1 == windows[i]['extent'][1] and y == 0))
            for point in ((q+dx,r+dy),(q+1,r+1)):
                delta = _distance(pixel(i,point),pixel(j,point))
                check(delta <= 3+1e-9)
                spread = max(spread,delta)
            comparisons.append([i,u,v,j,x,y])
            pairs.add(tuple(sorted((i,j))))
            if windows[i]['section'] != windows[j]['section']:
                counts['betweenFits'] += 1
    counts.update(windows=len(windows),positions=len(owners),pairs=len(pairs),sides=len(comparisons))
    return dict(sections=sources, windows=windows, comparisons=comparisons,
                summary=dict(counts),maxSpread=spread,permissions=[],seams=[],landings=[],surveyed=False)
