"""Index native grid windows before the independent terrain survey.

A partition locates each source square in a single window. This record
cannot resolve passage rights, decide adjacency or supply tactical cells.
"""
from itertools import product

from .panel_review31 import check
from .source_geometry import Frame
from .room_tiles import register


def partition(name, grid):
    check(grid['permissions'] == [] and grid['surveyed'] is False and grid['elevation'] is None)
    ft = grid['frame']
    check(ft['feet'] == 5 and ft['level'] == name and ft['tolerance'] == 3)
    obs = grid['observed']
    x, y = obs['x'], obs['y']
    # The proper raw raster bounds must be supplied by the source reader.
    frame = Frame(name, tuple(grid['dimensions']), x, y, ft['north'], 5, 3)
    width, height = ft['extent']
    report = register(frame, obs['independent'], (width, height), name)
    match = dict(report['frame'], origin=list(report['frame']['origin']))
    check(match == ft and not report['surveyed'] and not report['seams'])
    seen = {}
    for part in report['parts']:
        check('rows' not in part)
        a, b = part['first']
        c, d = part['end']
        check(0 <= a < c <= width and 0 <= b < d <= height)
        check(3 <= c-a <= 16 and 3 <= d-b <= 16)
        check(part['source_origin'] == frame.pixel(a, b))
        check(part['scale'] == frame.crop(a, b, c, d))
        for q, r in product(range(a, c), range(b, d)):
            check((q,r) not in seen)
            local = (q-a, r-b)
            actual = tuple(o + (j+.5)*size for o,j,size in
                           zip(part['source_origin'], local, ft['pixelSize']))
            recovered = frame.grid(*actual)
            check(abs(q+.5-recovered[0]) < 1e-8 and abs(r+.5-recovered[1]) < 1e-8)
            seen[(q,r)] = (part['tile'], local)
    check(len(seen) == width*height)
    return report,seen


def ten_foot_windows(name, grid):
    """Index four planning positions per printed cell, without surveying it.

    Keep cuts on printed lines. Never substitute estimated half marks for
    an independent measurement or use a planning position as a passable tile.
    """
    from fractions import Fraction
    from .panel_axes31 import native_fit

    check(grid['permissions'] == [] and grid['surveyed'] is False and grid['elevation'] is None)
    check(not any(k in grid for k in ('seams','rows','passages','landings')))
    f, obs = grid['frame'], grid['observed']
    check(type(f['feet']) is int and f['feet'] == 10)
    fit = native_fit(name, grid['dimensions'], obs['x'], obs['y'], f['north'], 10, obs['independent'])
    check(fit == f)
    w, h = fit['extent']

    def cuts(count):
        check(2 <= count <= 256)
        start = 0
        while start < count:
            # A nine-cell span becomes seven plus two, never eight plus one.
            end = min(count, start + 8)
            if end + 1 == count:
                end -= 1
            yield start, end
            start = end

    def coordinate(axis, k):
        marks = obs[axis]
        return marks[0] + Fraction(k*(marks[-1]-marks[0]), 2*(len(marks)-1))

    parts, seen = [], {}
    for i,(x0,x1) in enumerate(cuts(w)):
        for j,(y0,y1) in enumerate(cuts(h)):
            extent = [2*(x1-x0),2*(y1-y0)]
            check(all(4 <= n <= 16 and n % 2 == 0 for n in extent))
            parts.append(dict(tile=[i,j],first=[x0,y0],end=[x1,y1],extent=extent,
                              nativeOrigin=[float(coordinate('x',2*x0)),float(coordinate('y',2*y0))]))
            for u,v in product(range(extent[0]),range(extent[1])):
                q,r = 2*x0+u,2*y0+v
                key = (q//2,r//2,q%2,r%2)
                check(key not in seen)
                point = []
                for axis,k in [('x',q),('y',r)]:
                    center = (coordinate(axis,k)+coordinate(axis,k+1))/2
                    marks = obs[axis]
                    restored = (center-marks[0])*(len(marks)-1)/(marks[-1]-marks[0])
                    check(4*restored == 2*k+1)
                    point.append(float(center))
                seen[key] = dict(tile=[i,j],local=[u,v],native=point)
    check(len(seen) == 4*w*h)
    return dict(format='andnd.half-grid-review.1',frame=fit,parts=parts,
                permissions=[],surveyed=False,elevation=None,seams=[]),seen
