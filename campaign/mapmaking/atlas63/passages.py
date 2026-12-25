"""Offline passage observations. Coordinates are native pixels and zero-based cells.

Recognize narrow rectangular door symbols crossing a grid boundary, and runs
of parallel stair treads. A bare wall gap stays with the surface reader.
Never infer a destination, elevation or physical length from tread spacing.
"""
from collections import Counter, defaultdict
from math import floor, isfinite
import re

import cv2
import numpy as np


def _rectangles(ink, grid):
    """Find both the aperture of an outlined door and isolated filled leaves."""
    contours, hierarchy = cv2.findContours(ink, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    for i, contour in enumerate(contours):
        x, y, w, h = cv2.boundingRect(contour)
        vertical = h/grid['dy'] > w/grid['dx']
        thickness, span = sorted((w/grid['dx'], h/grid['dy']))
        if not (.07 <= thickness <= .42 and .32 <= span <= 1.08
                and span >= 1.65*thickness and min(w,h) >= 3):
            continue
        if cv2.contourArea(contour) < .77*(w-1)*(h-1):
            continue
        u = (x+(w-1)/2-grid['x'])/grid['dx']
        v = (y+(h-1)/2-grid['y'])/grid['dy']
        normal, along = (u,v) if vertical else (v,u)
        if abs(normal-round(normal)) > .10 or abs(along-floor(along)-.5) > .24:
            continue
        n, k = round(normal), floor(along)
        edge = ((k,n-1),(k,n)) if vertical else ((n-1,k),(n,k))
        # A solid strip can also be a short wall. Only a bounded aperture
        # with wall evidence is sufficient to reopen an inferred barrier.
        hollow = bool(hierarchy[0,i,3] >= 0)
        if not hollow and span >= .9:
            continue
        yield edge, [x,y,x+w,y+h], hollow


def _treads(tile):
    """Reject uniform fill, single rules and irregular type strokes."""
    for axis, patch in [('horizontal',tile), ('vertical',tile.T)]:
        if min(patch.shape) < 10:
            continue
        profile = patch.mean(axis=1)
        hits = np.flatnonzero(profile >= .55)
        if len(hits) < 4:
            continue
        bands = np.split(hits, np.flatnonzero(np.diff(hits)>1)+1)
        centers = np.array([band.mean() for band in bands])
        if not 4 <= len(bands) <= 16 or np.ptp(centers) < len(profile)*.38:
            continue
        spacing = np.diff(centers)
        if spacing.max() > 1.6*spacing.min() or profile.mean() > .64:
            continue
        common = np.logical_and.reduce([patch[b].any(axis=0) for b in bands])
        if common.mean() >= .42:
            return {'axis':axis, 'treads':len(bands)}


_GATES = {
    'locked':r'\b(?:lock(?:ed)?|keyed|sealed|barred|requires? (?:a )?key)\b',
    'hidden':r'\b(?:hidden|secret|concealed)\b',
    'one-way':r'\b(?:one[- ]?way|exit only|entry only)\b|[→←↑↓]',
    'blocked':r'\b(?:blocked|collapsed|impassable|closed|trapped|no entry)\b',
}
_MARKS = {'s':'hidden', 'l':'locked'}
_STAIR = re.compile(r'\b(?:stairs?|staircase|stairway|steps?)\b', re.I)
_LENGTH = re.compile(r"\b(\d+(?:\.\d+)?)\s*(ft\b|feet\b|foot\b|['′]|m\b|met(?:er|re)s?\b|squares?\b)", re.I)
_SIGHT = re.compile(r"\b(?:line of sight|sight|los)\s*[:=]?\s*" + _LENGTH.pattern, re.I)


def _annotate(stair):
    texts = stair['evidence']['lines']
    directions, labels, lengths, sights = set(), set(), set(), set()
    for line in texts:
        text = line['text'].upper()
        for number, unit in _SIGHT.findall(text):
            if unit.startswith('S') or float(number)<=0:
                stair['restrictions'].append('ambiguous sight')
            else:
                sights.add(float(number) / (.3048 if unit.startswith('M') else 1))
        text = _SIGHT.sub(' ',text).strip(' ,;·')
        directions.update('up' if d == 'UP' else 'down'
                          for d in re.findall(r'\b(UP|DOWN|DN)\b', text))
        for number, unit in _LENGTH.findall(text):
            unit = 'm' if unit.startswith('M') else 'squares' if unit.startswith('S') else 'ft'
            lengths.add((float(number),unit))
        # Keep identifiers only in compact stair legends, never prose.
        key = _LENGTH.sub(' ', _STAIR.sub(' ',text))
        key = re.sub(r'\b(?:UP|DOWN|DN)\b',' ',key).strip(' -:#()')
        if re.fullmatch(r'[A-Z]{1,3}[-.]?\d{0,4}|\d{1,4}',key):
            labels.add(key)
    stair['direction'] = next(iter(directions)) if len(directions)==1 else None
    stair['label'] = next(iter(labels)) if len(labels)==1 else None
    stair['length'], stair['unit'] = next(iter(lengths)) if len(lengths)==1 else (None,None)
    if len(sights)>1:
        stair['restrictions'].append('conflicting sight')
    elif sights:
        stair['shotFeet']=next(iter(sights))
    if len(lengths)>1 or any(length<=0 for length,_ in lengths):
        stair['restrictions'].append('ambiguous length')


def _thresholds(rgb, grid, rows):
    """Repeated, contrasting single/double tiles flanked by blocked cells."""
    colors = {}
    for r,row in enumerate(rows):
        for c,value in enumerate(row):
            if value!='.':
                continue
            x,y = grid['x']+c*grid['dx'], grid['y']+r*grid['dy']
            xs = [int(x+t*grid['dx']) for t in (.25,.5,.75)]
            ys = [int(y+t*grid['dy']) for t in (.25,.5,.75)]
            if min(xs+ys)<0 or xs[-1]>=rgb.shape[1] or ys[-1]>=rgb.shape[0]:
                continue
            sample = rgb[np.ix_(ys,xs)].reshape(-1,3)
            if np.ptp(sample,axis=0).max() <= 16:
                colors[r,c] = tuple((sample[4]//16).tolist())
    counts = Counter(colors.values())
    groups = defaultdict(list)
    junctions = defaultdict(list)
    for (r,c),color in colors.items():
        if not 2 <= counts[color] <= max(4,len(colors)*.12):
            continue
        for dr,dc in [(0,1),(1,0)]:
            def pos(i,j):
                return r+i*dr+j*dc,c+i*dc+j*dr
            width = 2 if colors.get(pos(0,1))==color else 1
            ends = [pos(0,-1),pos(0,width)]
            if not all(0<=y<len(rows) and 0<=x<len(rows[y]) for y,x in ends):
                continue
            flanks=sum(rows[y][x]=='#' for y,x in ends)
            if not flanks or (flanks==1 and (width!=1 or color in (colors.get(p) for p in ends))):
                continue
            sides = [colors.get(pos(i,j)) for i in (-1,1) for j in range(width)]
            if all(other and max(abs(a-b) for a,b in zip(color,other))>=3
                   for other in sides):
                lanes=[(pos(-1,j),pos(0,j),pos(1,j)) for j in range(width)]
                if flanks==2:
                    groups[color].append(lanes)
                elif sides[0]!=sides[1]:
                    # At a junction require a boundary between two materials
                    # and independent instances of this symbol on this sheet.
                    junctions[color].append(lanes)
    for color,instances in groups.items():
        if len(instances)>=2:
            yield from instances
            yield from junctions[color]


def detect(rgb, grid, surface, lines=(), *, extra_groups=(), veto=(), conflict=False):
    rows = surface['rows']
    nr, nc = grid['rows'], grid['cols']
    dx, dy = grid['dx'], grid['dy']
    if len(rows)!=nr or any(len(row)!=nc for row in rows) or min(dx,dy)<=0:
        raise ValueError('surface and grid dimensions disagree')
    walls = {tuple(sorted(map(tuple,edge))) for edge in surface['walls']}
    def walk(cell):
        r,c = cell
        return 0<=r<nr and 0<=c<nc and rows[r][c]=='.'

    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    ink = cv2.threshold(gray,0,1,cv2.THRESH_BINARY_INV|cv2.THRESH_OTSU)[1]
    doors, stairs, holds = {}, {}, []
    def door(edge):
        a,b = edge
        return doors.setdefault(edge, dict(a=list(a), b=list(b), open=False,
            restrictions=[], evidence=dict(wall=edge in walls, lines=[], symbols=[])))

    def landing(cell):
        return stairs.setdefault(cell, dict(at=list(cell), restrictions=[], evidence=dict(lines=[])))

    for edge, box, hollow in _rectangles(ink,grid):
        if not all(map(walk,edge)):
            if hollow and any(map(walk,edge)):
                holds.append(f'door {edge}: endpoint outside floor')
            continue
        item = door(edge)
        item['evidence']['symbols'].append(dict(box=box,hollow=hollow))
        item['open'] |= hollow and edge in walls

    for r,row in enumerate(rows):
        for c,value in enumerate(row):
            if value!='.':
                continue
            x0,x1 = [round(grid['x']+(c+d)*dx) for d in (.08,.92)]
            y0,y1 = [round(grid['y']+(r+d)*dy) for d in (.08,.92)]
            marks = _treads(ink[max(0,y0):max(0,y1),max(0,x0):max(0,x1)])
            if marks:
                landing((r,c))['evidence'].update(marks,box=[x0,y0,x1,y1])

    thresholds = []
    seen = set()
    for lanes in [*extra_groups, *_thresholds(rgb,grid,rows)]:
        key = tuple(lanes)
        if key in seen:
            continue
        seen.add(key)
        group = []
        for left,at,right in lanes:
            for edge in [(left,at),(at,right)]:
                item = door(edge)
                item['at'] = list(at)
                item['evidence']['thresholdWidth'] = len(lanes)
                item['open'] |= edge not in walls
                group.append(item)
        thresholds.append(group)

    # Process explicit stair legends first so separate lock annotations bind
    # independently of OCR reading order.
    for line in sorted(lines, key=lambda value: not _STAIR.search(value['text'])):
        text = line['text'].lower().strip()
        gates = [name for name,pattern in _GATES.items() if re.search(pattern,text)]
        if text in _MARKS:
            gates.append(_MARKS[text])
        direction_key = re.fullmatch(r'(?:north|n)\s*(?:is|:|=|-)?\s*(?:up|down)|(?:up|down)\s*(?:is|:|=)?\s*(?:north|n)',text.strip())
        is_stair = _STAIR.search(text) or not direction_key and re.search(r'\b(up|down|dn)\b',text)
        is_door = re.search(r'\b(door|doorway|gate|portal)\b',text)
        if not (is_stair or is_door or gates):
            continue
        x0,y0,x1,y1 = map(float,line['box'])
        source = dict(box=[x0,y0,x1,y1], text=line['text'])
        u,v = ((x0+x1)/2-grid['x'])/dx, ((y0+y1)/2-grid['y'])/dy
        cell = r,c = floor(v),floor(u)
        if gates and not is_door and not is_stair and cell in stairs:
            stair = stairs[cell]
            stair['restrictions'].extend(gates)
            stair['evidence']['lines'].append(source)
            if max(abs(u-c-.5),abs(v-r-.5))<.20:
                continue
        if is_stair and not is_door:
            if not walk(cell) or (cell not in stairs and not _STAIR.search(text)):
                holds.append(f'stair {cell}: label without floor or treads')
                continue
            targets = [landing(cell)]
        else:
            choices = [((r,c-1),(r,c)), ((r,c),(r,c+1)),
                       ((r-1,c),(r,c)), ((r,c),(r+1,c))]
            near = [edge for edge in choices if all(map(walk,edge)) and
                    abs(u-(edge[0][1]+edge[1][1]+1)/2)<=.46 and
                    abs(v-(edge[0][0]+edge[1][0]+1)/2)<=.46]
            on_tile = [edge for edge,item in doors.items() if item.get('at')==list(cell)]
            known = on_tile or [edge for edge in near if edge in doors or edge in walls]
            if not known and gates:
                known = [edge for edge in choices if edge in doors]
            targets = [door(edge) for edge in known or (near if text not in _MARKS else [])]
            if not targets:
                holds.append(f'door {cell}: unbound marker')
            if len(targets)>1 and not on_tile:
                gates.append('ambiguous marker')
        for item in targets:
            item['evidence']['lines'].append(source)
            item['restrictions'].extend(gates)

    for edge,item in doors.items():
        if edge in veto:
            item['restrictions'].append('source boundary')
        if conflict:
            item['restrictions'].append('source conflict')
    for group in thresholds:
        if any(item['restrictions'] or not item['open'] for item in group):
            # No side approach may bypass a restricted threshold at a junction.
            for r,c in {tuple(item['at']) for item in group}:
                for p in [(r-1,c),(r+1,c),(r,c-1),(r,c+1)]:
                    if walk(p):
                        side=door(tuple(sorted(((r,c),p))))
                        if side not in group:
                            group.append(side)
            for item in group:
                item['restrictions'].append('restricted threshold')
    for edge,item in doors.items():
        restrictions = item['restrictions']
        if not item['open']:
            restrictions.append('unconfirmed opening')
        if restrictions:
            item['open'] = False
            holds.append(f'door {edge}: {", ".join(restrictions)}')
    for cell,item in stairs.items():
        if conflict:
            item['restrictions'].append('source conflict')
        _annotate(item)
        if not item['direction'] or not item['label'] or item['restrictions']:
            holds.append(f'stair {cell}: restricted or missing unique direction and label')
    return dict(doors=list(doors.values()),stairs=list(stairs.values()),holds=holds)


def pair(sheets):
    """Link complementary uniquely named endpoints. Sheet order has no elevation meaning."""
    groups = defaultdict(list)
    links, holds = [], []
    for index,sheet in enumerate(sheets):
        for stair in sheet['stairs']:
            label = stair['label']
            if not label:
                holds.append(f'sheet {index} stair {stair["at"]}: no unique label')
                continue
            groups[label].append((index, stair, sheet.get('elevation')))
    for label,mates in groups.items():
        if len(mates)!=2 or {s['direction'] for _,s,_ in mates}!={'up','down'}:
            holds.append(f'{label}: missing or ambiguous mates')
            continue
        (i,a,low),(j,b,high) = sorted(mates,key=lambda m:m[1]['direction']=='down')
        lengths = {(s['length'],s['unit']) for s in (a,b) if s['length'] is not None}
        if (i==j or a['restrictions'] or b['restrictions'] or len(lengths)>1
                or (low is not None and high is not None
                    and not (isfinite(low) and isfinite(high) and low<high))):
            holds.append(f'{label}: restricted or conflicting endpoint evidence')
            continue
        length,unit = next(iter(lengths),(None,None))
        link=dict(label=label,a=[i,*a['at']],b=[j,*b['at']],length=length,unit=unit)
        sights={s['shotFeet'] for s in (a,b) if 'shotFeet' in s}
        if len(sights)>1:
            holds.append(f'{label}: conflicting sight distances')
        elif sights:
            link['shotFeet']=next(iter(sights))
        links.append(link)
    return dict(links=links,holds=holds)
