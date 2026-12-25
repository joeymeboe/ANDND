"""Add independent authoring windows without moving a previous registration."""
from collections import defaultdict
from fractions import Fraction
from functools import lru_cache
from itertools import product
from .panel_review31 import check
from .panel_axes31 import native_fit
from .room_tiles import spans


def area(cut):
    a, b, c, d = cut
    return (b-a)*(d-c)


def extend(name, dims, sample, previous):
    """Only split at a fixed midpoint or the original boundary. Keep wider failures."""
    check(previous['permissions'] == [] and previous['elevation'] is None and previous['surveyed'] is False)
    old, obs = previous['frame'], previous['observed']
    check(old['feet'] in (5, 10) and old['tolerance'] == 3)
    x, y = sample['x'], sample['y']
    for marks, edge in zip((x, y), dims):
        check(4 <= len(marks) <= 513 and all(type(v) is int and 0 <= v <= edge for v in marks))
        check(all(b-a >= 8 for a,b in zip(marks, marks[1:])))
    a, c = x.index(obs['x'][0]), y.index(obs['y'][0])
    b, d = a+len(obs['x'])-1, c+len(obs['y'])-1
    check(x[a:b+1] == obs['x'] and y[c:d+1] == obs['y'])
    original = (a,b,c,d)
    root = (0,len(x)-1,0,len(y)-1)
    minimum = 3 if old['feet'] == 5 else 2
    trials = {}

    def fit(cut):
        u,v,w,z = cut
        return native_fit(name, dims, x[u:v+1], y[w:z+1], old['north'], old['feet'], obs['independent'])

    check(fit(original) == old)
    if original != root:
        try:
            fit(root)
        except ValueError:
            pass
        else:
            raise ValueError('Reassess wider measurement')

    @lru_cache(None)
    def consider(cut):
        if cut == original:
            return (cut,)
        u,v,w,z = cut
        touches = u < b and a < v and w < d and c < z
        if touches:
            check(u <= a < b <= v and w <= c < d <= z)
        else:
            if min(v-u,z-w) < minimum:
                return ()
            try:
                trials[cut] = fit(cut)
                return (cut,)
            except ValueError:
                trials[cut] = None
        plans = [] if touches else [()]
        for mid in sorted({a, b, (u+v+1)//2} if touches else {(u+v+1)//2}):
            if u < mid < v and not (touches and a < mid < b):
                plans.append(consider((u,mid,w,z))+consider((mid,v,w,z)))
        for mid in sorted({c, d, (w+z+1)//2} if touches else {(w+z+1)//2}):
            if w < mid < z and not (touches and c < mid < d):
                plans.append(consider((u,v,w,mid))+consider((u,v,mid,z)))
        check(plans)
        return min(plans, key=lambda p:(-sum(map(area,p)), len(p), p))

    cuts = consider(root)
    check(cuts.count(original) == 1)
    vertices, occupied = defaultdict(list), set()
    results = []
    for cut in (original, *sorted(set(cuts)-{original})):
        u,v,w,z = cut
        f = fit(cut)
        for i,j in product(range(u,v+1),range(w,z+1)):
            point = [axis[lo]+Fraction((k-lo)*(axis[hi]-axis[lo]),hi-lo)
                     for axis,lo,hi,k in ((x,u,v,i),(y,w,z,j))]
            vertices[i,j].append(point)
            for k,coord in enumerate(point):
                recovered = (float(coord)-f['origin'][k])/f['pixelSize'][k]
                check(abs(recovered-(i-u,j-w)[k]) < 1e-7)
        if cut != original and f['feet'] == 5:
            parts = [[left,right,top,bottom] for (left,right),(top,bottom)
                     in product(spans(v-u),spans(z-w))]
        else:
            parts = []  # keep existing partitions and use the separate ten-foot adapter
        for coord in product(range(u,v),range(w,z)):
            check(coord not in occupied)
            occupied.add(coord)
        results.append(dict(cut=list(cut),frame=f,parts=parts))
    diffs = [max(max(v)-min(v) for v in zip(*group)) for group in vertices.values() if len(group)>1]
    check(all(d <= 3 for d in diffs))
    return dict(windows=results,trials=len(trials),passed=sum(f is not None for f in trials.values()),
                held=area(root)-len(occupied),added=len(occupied)-area(original),
                common=len(diffs),spread=float(max(diffs,default=0)),permissions=[],seams=[])
