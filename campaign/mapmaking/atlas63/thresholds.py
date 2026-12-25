"""Independent threshold probes for authoring. Never infer access from connectivity."""
from collections import Counter, defaultdict
from math import ceil, floor

import cv2
import numpy as np

from . import boundaries, passages


def _cells(rgb, g):
    """Sample the native grid, including the negative space of the floor mask."""
    def indices(axis, n):
        points = np.arange(n)[:,None] + np.linspace(.22,.78,7)
        return np.floor(g[axis]+points*g['d'+axis]).astype(int)
    xs,ys = indices('x',g['cols']),indices('y',g['rows'])
    for r,y in enumerate(ys):
        if y[0]<0 or y[-1]>=len(rgb):
            continue
        for c,x in enumerate(xs):
            if x[0]<0 or x[-1]>=rgb.shape[1]:
                continue
            patch = rgb[np.ix_(y,x)].reshape(-1,3)
            if np.ptp(patch,axis=0).max()<=16:
                yield (r,c), tuple(map(int,patch[24]))


def _distinct(a,b):
    return max(abs(i-j) for i,j in zip(a,b))>=40


def _repeated(colors, floor_cells):
    """Match single/double accents across rotations with facing fronts and jambs."""
    counts = Counter(colors.values())
    groups = defaultdict(list)
    for (r,c),tone in colors.items():
        if counts[tone]>max(4,len(colors)*.12):
            continue
        for dr,dc in ((0,1),(1,0)):
            def pos(i,j):
                return r+i*dr+j*dc,c+i*dc+j*dr
            width = 1+int(colors.get(pos(0,1))==tone)
            ends = [pos(0,-1),pos(0,width)]
            if not all(p in colors and _distinct(tone,colors[p]) for p in ends):
                continue
            lanes = [(pos(-1,j),pos(0,j),pos(1,j)) for j in range(width)]
            approaches = [p for a,_,b in lanes for p in (a,b)]
            if not all(p in floor_cells and p in colors and _distinct(tone,colors[p])
                       for p in approaches):
                continue
            jambs = [p for p in ends if p not in floor_cells]
            if len(jambs)==2 or (len(jambs)==1 and width==1 and
                                 colors[approaches[0]]!=colors[approaches[1]]):
                groups[tone].append((lanes,len(jambs)))
    for tone, instances in groups.items():
        support = sum(j==2 for _,j in instances)
        for lanes,jambs in instances:
            yield lanes, dict(kind='tile',rgb=list(tone),jambs=jambs,repetitions=support)


def _frames(rgb,g,colors,walk):
    """A hollow leaf on one edge can explain an omitted matching floor patch."""
    gray = cv2.cvtColor(rgb,cv2.COLOR_RGB2GRAY)
    ink = cv2.threshold(gray,0,1,cv2.THRESH_BINARY_INV|cv2.THRESH_OTSU)[1]
    for (a,b),box,hollow in passages._rectangles(ink,g):
        if not hollow or (a in walk)==(b in walk):
            continue
        start,mid = (a,b) if a in walk else (b,a)
        dr,dc = mid[0]-start[0],mid[1]-start[1]
        end = mid[0]+dr,mid[1]+dc
        if end not in walk or any(p not in colors for p in (start,mid,end)):
            continue
        if any(_distinct(colors[mid],colors[p]) for p in (start,end)):
            continue
        sides = [(mid[0]+d*dc,mid[1]+d*dr) for d in (-1,1)]
        if not all(p in colors and p not in walk and _distinct(colors[mid],colors[p])
                   for p in sides):
            continue
        yield [tuple(sorted((start,mid,end)))], dict(kind='frame',box=box,edge=[list(a),list(b)])


def _edges(segment,walk,g):
    """Intersect an authored segment with cardinal center-to-center paths."""
    for vertical in (True,False):
        (x,y),(u,v) = segment if vertical else [p[::-1] for p in segment]
        if y==v:
            continue
        limit = g['rows' if vertical else 'cols']
        for i in range(max(0,ceil(min(y,v)-.5)),min(floor(max(y,v)-.5)+1,limit)):
            at = x+(i+.5-y)*(u-x)/(v-y)
            for j in range(ceil(at-.5),floor(at+.5)+1):
                a,b = ((i,j-1),(i,j)) if vertical else ((j-1,i),(j,i))
                if a in walk and b in walk:
                    yield a,b


def _cut(rgb,g,a,b):
    r,c = a
    dr,dc = b[0]-r,b[1]-c
    x,y = g['x']+g['dx']*(c+.5+.5*dc), g['y']+g['dy']*(r+.5+.5*dr)
    dx,dy = g['dx']*(.5 if dc else .34),g['dy']*(.5 if dr else .34)
    if x-dx<0 or y-dy<0 or x+dx>rgb.shape[1] or y+dy>len(rgb):
        return True
    strip = rgb[round(y-dy):round(y+dy),round(x-dx):round(x+dx)]
    return boundaries._cut(boundaries._contrast(strip if dc else strip.swapaxes(0,1)),
                           g['dx'] if dc else g['dy'])


def detect(rgb,g,area,local=(),geometry=None):
    geometry = geometry or {}
    rows = area['rows']
    walk = {(r,c) for r,row in enumerate(rows) for c,v in enumerate(row) if v=='.'}
    uncertain = set(map(tuple,area['uncertain']))
    colors = dict(_cells(rgb,g)) if min(g['dx'],g['dy'])>=5 else {}
    candidates = list(_repeated(colors,walk))
    candidates.extend(_frames(rgb,g,colors,walk))
    recovered, observations, groups = set(), [], []
    walls = {tuple(sorted(map(tuple,edge))) for edge in area['walls']}
    materials = area['evidence'].get('regions',{}).get('digital',{})
    for lanes,proof in candidates:
        cells = {m for _,m,_ in lanes}
        edges = [edge for left,mid,right in lanes for edge in ((left,mid),(mid,right))]
        reasons = []
        if proof['kind']=='tile' and proof['rgb'] in (materials.get('wallRGB'),materials.get('rimRGB')):
            reasons.append('wall or exterior material')
        if proof.get('repetitions',2)<2:
            reasons.append('insufficient repetition')
        if any(p in uncertain and p in walk for lane in lanes for p in lane):
            reasons.append('uncertain approach')
        frame = tuple(map(tuple,proof.get('edge',[])))
        if any(e!=frame and (e in walls or _cut(rgb,g,*e)) for e in edges):
            reasons.append('solid crossing')
        if geometry.get('conflicts'):
            reasons.append('source conflict')
        observations.append(dict(proof, lanes=[[list(p) for p in lane] for lane in lanes],
                                 holds=reasons))
        if reasons:
            continue
        recovered.update(cells-walk)
        groups.append(lanes)
        if frame:
            walls.add(frame)
    walk.update(recovered)
    area['rows'] = [''.join('.' if (r,c) in recovered else v for c,v in enumerate(row))
                    for r,row in enumerate(rows)]
    area['uncertain'] = [list(p) for p in sorted(uncertain-recovered)]
    veto = set()
    for segment in geometry.get('walls',[]):
        veto.update(_edges(segment,walk,g))
    for portal in geometry.get('portals',[]):
        veto.update(_edges(portal['bounds'],walk,g))
    area['walls'] = [[list(a),list(b)] for a,b in sorted(walls|veto)]
    area['evidence']['thresholds'] = dict(candidates=observations,
        recovered=[list(p) for p in sorted(recovered)],sourceCuts=len(veto))
    result = passages.detect(rgb,g,area,local,extra_groups=groups,veto=veto,
                             conflict=bool(geometry.get('conflicts')))
    witnessed = {edge for lanes in groups for a,m,b in lanes for edge in ((a,m),(m,b))}
    for d in result['doors']:
        edge = tuple(d['a']),tuple(d['b'])
        d['verifiedOpening'] = edge in witnessed and d['open'] and not d['restrictions']
    return result
