"""Read original sheets directly. No reference grid, room list or answer file."""
import argparse
from collections import defaultdict
from hashlib import sha256
import json
import math
from pathlib import Path
import re
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image

from ..source63 import extract
from . import grid, outlines, passages, register, sources, thresholds, verification


def _native_tiles(rgb, lines):
    """Recover the period when native PDF glyphs dominate edge votes.

    Only use a uniform, closed rim around an actual text run. Keep the
    original page for barrier, material, crossing and passage evidence.
    """
    cleaned = rgb.copy()
    boxes = []
    for line in lines:
        if line.get('method') != 'native':
            continue
        x,y,u,v = map(int,line['box'])
        if x < 3 or y < 3 or u+3 >= rgb.shape[1] or v+3 >= rgb.shape[0]:
            continue
        box = rgb[y-3:v+3,x-3:u+3]
        color = box[0,0]
        if np.all(box[[0,-1],:] == color) and np.all(box[:,[0,-1]] == color):
            cleaned[y-2:v+2,x-2:u+2] = color
            boxes.append([x-2,y-2,u+2,v+2])
    panel = grid._flat_panel(cleaned) if boxes else None
    if panel:
        outline = outlines.propose(cleaned)
        if outline and outline['method']=='palette':
            return panel, outline, boxes


def observe(page, image, doc_hash, *, observations=None):
    rgb=np.asarray(image.convert('RGB'))
    lines=page['lines']
    outline=outlines.propose(rgb)
    cal=grid.calibrate(rgb,lines)
    g=cal['grid']
    if not g and lines:
        fallback=_native_tiles(rgb,lines)
        if fallback:
            (g,panel),outline,boxes=fallback
            cal['grid']=g
            cal['evidence'].update(panel=panel,nativeTextBoxes=boxes)
            cal['holds']=[h for h in cal['holds'] if not h.startswith('grid requires repeated lines')]
            if panel['box']!=[0,0,rgb.shape[1],rgb.shape[0]]:
                cal['holds'].append('outlying page bands excluded from geometry, see panel box')
    geometry=sources.select(observations,g,image.size)
    g=cal['grid']=geometry['grid']
    if geometry['kind']=='uvtt':
        cal['holds']=[h for h in cal['holds'] if not h.startswith('grid requires repeated lines')]
    cal['holds'].extend(geometry['holds'])
    if g and not outline:
        outline=outlines.ruled(rgb,g)
        if outline:
            cal['holds'].append('review grid-derived wall and interior materials')
    source=dict(sha256=doc_hash, page=page['page'], size=list(image.size))
    record=dict(id=page['doc']+'p'+str(page['page']), source=source, geometry=geometry, outline=outline, calibration=cal,
                holds=list(cal['holds']), marks={}, entries=[])
    if not outline:
        record['holds'].append('no supported playable outline')
    if not g or not outline:
        return record
    area=record['surface']=outlines.project(rgb,g,outline)
    # Partition material runs at known source segments before ranking. The
    # crossing pass recomputes vetoes after excluded-cell probes as well.
    segments=geometry['walls']+[p['bounds'] for p in geometry['portals']]
    sourceCuts=set()
    if segments:
        rows=area['evidence'].get('candidateRows',area['rows'])
        candidates={(r,c) for r,row in enumerate(rows) for c,v in enumerate(row) if v=='.'}
        for line in segments:
            sourceCuts.update(thresholds._edges(line,candidates,g))
    verification.audit(rgb,g,outline,area,source_cuts=sorted(sourceCuts))
    # Legends still count for scale and heading, never as a local lock
    # or stair command at the closest map edge.
    local=[line for line in lines if all(g[k]<=sum(line['box'][i::2])*.5<g[k]+g['d'+k]*g[n]
           for i,(k,n) in enumerate((('x','cols'),('y','rows'))))]
    crossings=record['passages']=thresholds.detect(rgb,g,area,local,geometry)
    verification.edges(area,crossings)
    # A symbol can explain an ink barrier. An unsupported gap in floor
    # coverage needs independent confirmation before it can become a door.
    gaps={tuple(sorted(map(tuple,cut['edge']))) for cut in area['evidence'].get('crossings',{}).get('cuts',[])
          if 'outside' in cut['reasons'] or ('void' in cut['reasons'] and 'barrier' not in cut['reasons'])}
    for door in crossings['doors']:
        if door['open'] and tuple(sorted((tuple(door['a']),tuple(door['b'])))) in gaps:
            door['open']=False
            door['restrictions'].append('unsupported gap')
            crossings['holds'].append('door conflicts with outline gap')
    record['holds']+=area['holds']+crossings['holds']
    if area['uncertain']:
        record['holds'].append(f"{len(area['uncertain'])} uncertain squares")
    marks=defaultdict(set)
    for line in lines:
        text=line['text'].strip()
        left,top,right,bottom=line['box']
        c=math.floor(((left+right)*.5-g['x'])/g['dx'])
        r=math.floor(((top+bottom)*.5-g['y'])/g['dy'])
        if not (0<=r<g['rows'] and 0<=c<g['cols']):
            continue
        marker=re.fullmatch(r'(?:anchor|align|datum|landmark)\s*[:#-]?\s*([a-z0-9_-]+)',text,re.I)
        if marker:
            marks['mark-'+marker[1].lower()].add((r,c))
        if re.fullmatch(r'(?:entrance|entry|start(?: here)?|way in)',text,re.I):
            # A name in the margin must not create walkable floor.
            if area['rows'][r][c]=='.':
                record['entries'].append(dict(at=[r,c],box=line['box'],text=text))
            else:
                record['holds'].append('entry label outside supported floor')
    for name,cells in marks.items():
        if len(cells)==1:
            record['marks'][name]=list(next(iter(cells)))
        else:
            record['holds'].append('conflicting landmark '+name)
    return record


def _order(sheets, links, holds):
    stories=[s['calibration'].get('height') for s in sheets]
    if len(sheets)==1:
        return [stories[0] if stories[0] is not None else 0]
    elevations=[s['calibration'].get('elevationFeet') for s in sheets]
    if None not in stories and len(set(stories))==len(sheets):
        if any(x is not None and y is not None and (x-y)*(stories[i]-stories[j])<=0
               for i,x in enumerate(elevations) for j,y in enumerate(elevations) if i<j):
            holds.append('conflicting stories and elevations')
            return
        return stories
    if None not in elevations and len(set(elevations))==len(sheets):
        heights=[sorted(elevations).index(h) for h in elevations]
    else:
        # Only a unique topological order gives relative levels.
        todo=set(range(len(sheets)))
        edges={(x['a'][0],x['b'][0]) for x in links}
        levels=[]
        while todo:
            ready=todo-{b for a,b in edges if a in todo}
            if len(ready)!=1:
                holds.append('unresolved vertical order')
                return
            levels+=list(ready)
            todo-=ready
        heights=[levels.index(i) for i in range(len(sheets))]
    for known in [stories,elevations]:
        if any(x is not None and y is not None and (x-y)*(heights[i]-heights[j])<=0
               for i,x in enumerate(known) for j,y in enumerate(known) if i<j):
            holds.append('vertical order contradicts source')
            return
    holds.append('relative floor order only, vertical spacing for preview')
    return heights


def _entry(plan, choices, holds):
    if len(choices)==1:
        return choices[0], 'printed entrance'
    holds.append('no unique printed start, using rehearsal position')
    # Pick a reproducible peripheral square on the largest connected component.
    # Respect every partition. Disconnected cells remain in the compiler input.
    floor=plan['floors'][0]
    cells={(r,c) for r,row in enumerate(floor['rows']) for c,v in enumerate(row) if v=='.'}
    blocked={frozenset((tuple(w['a'][1:]),tuple(w['b'][1:]))) for w in plan['walls']
             if w['a'][0]==floor['id']}
    def flood(p):
        order=[p]
        seen={p}
        for a in order:
            r,c=a
            for q in [(r-1,c),(r,c-1),(r,c+1),(r+1,c)]:
                if q in cells and q not in seen and frozenset((a,q)) not in blocked:
                    order.append(q)
                    seen.add(q)
        return order
    biggest=[]
    todo=set(cells)
    for p in sorted(cells):
        if p in todo:
            component=flood(p)
            todo.difference_update(component)
            if len(component)>len(biggest):
                biggest=component
    return [floor['id'],*biggest[-1]],'peripheral test position'


def propose(sheets):
    holds=[s['id']+' '+reason for s in sheets for reason in s['holds']]
    report=dict(sheets=sheets,holds=holds,plan=None,authority='authoring-only',permissions=[])
    if not sheets or any('surface' not in s or not any('.' in r for r in s['surface']['rows']) for s in sheets):
        holds.append('missing grid or floor, no partial stack promoted')
        return report
    if any(any('conflicting' in h for h in s['calibration']['holds']) for s in sheets):
        holds.append('conflicting legend, no unqualified scale or heading')
        return report
    # Convert square sizes explicitly declared as multiples of five feet.
    factors=[]
    for s in sheets:
        feet=s['calibration']['feet']
        if feet is None:
            holds.append(s['id']+' assuming five feet for rehearsal')
            feet=5
        if feet%5 or not 5<=feet<=20:
            holds.append('unsupported physical scale '+str(feet))
            return report
        factors.append(int(feet//5))

    paired=report['pairing']=passages.pair([dict(s['passages'],elevation=s['calibration']['height']) for s in sheets])
    holds.extend(paired['holds'])
    heights=_order(sheets,paired['links'],holds)
    if not heights:
        return report
    plan=dict(version=1,feet=5,floors=[],walls=[],doors=[],stairs=[])
    entries=[]
    report['inspectionDoors']=[]
    def center(i,rc):
        n=factors[i]
        return [sheets[i]['id'],*(n*x+n//2 for x in rc)]
    for i,s in enumerate(sheets):
        n=factors[i]
        rows=[''.join(v*n for v in row) for row in s['surface']['rows'] for _ in range(n)]
        floor=dict(id=s['id'],layer=i+1,rows=rows,height=heights[i],rotation=s['calibration']['rotation'],
                   marks={k:center(i,v)[1:] for k,v in s['marks'].items()})
        plan['floors'].append(floor)
        entries.extend(center(i,e['at']) for e in s['entries'])
        walls={tuple(sorted((tuple(a),tuple(b)))):None for a,b in s['surface']['walls']}
        for d in s['passages']['doors']:
            pair=tuple(sorted((tuple(d['a']),tuple(d['b']))))
            walls[pair]=d if d['open'] and not d['restrictions'] else None
        for (a,b),door in sorted(walls.items()):
            dr,dc=b[0]-a[0],b[1]-a[1]
            if dr+dc!=1 or min(dr,dc)<0:
                raise ValueError('non-cardinal boundary')
            for k in range(n):
                y,x=a[0]*n+dr*(n-1)+dc*k,a[1]*n+dc*(n-1)+dr*k
                edge=dict(a=[s['id'],y,x],b=[s['id'],y+dr,x+dc])
                if door and k==n//2:
                    ident='door-'+str(len(plan['doors'])+1)
                    plan['doors'].append(dict(edge,id=ident))
                    if door.get('verifiedOpening'):
                        report['inspectionDoors'].append(ident)
                else:
                    plan['walls'].append(edge)
    if len(sheets)>1:
        fit=report['alignment']=register.align(plan['floors'])
        holds.extend(fit['holds'])
        if fit['holds']:
            return report
        for f in plan['floors']:
            f['marks']=fit['marks'].get(f['id'],{})
            f['rotation']=fit['rotations'].get(f['id'])
            if f['rotation'] is None:
                holds.append(f['id']+' ambiguous orientation')
                return report
    else:
        plan['floors'][0]['rotation']=plan['floors'][0]['rotation'] or 0
    for index,link in enumerate(paired['links']):
        a,b=link['a'],link['b']
        if heights[a[0]]>=heights[b[0]]:
            holds.append('contradictory stair '+link['label'])
            continue
        length,unit=link['length'],link['unit']
        if length is None or (unit=='squares' and (factors[a[0]]!=factors[b[0]] or
                any(sheets[t[0]]['calibration']['feet'] is None for t in [a,b]))):
            holds.append('unmeasured stair '+link['label'])
            continue
        feet=length*{'ft':1,'m':1/.3048,'squares':5*factors[a[0]]}[unit]
        sight={}
        if 'shotFeet' in link:
            sight['shotFeet']=link['shotFeet']
        else:
            holds.append('no sight measurement for stair '+link['label'])
        for point in (a,b):
            plan['stairs'].append(dict(id='flight-'+str(index+1),at=center(point[0],point[1:]),
                                       feet=feet,direction='both',**sight))
    plan['entry'],report['startMethod']=_entry(plan,entries,holds)
    report['plan']=plan
    return report


def read(paths, *, supplement=None):
    sheets=[]
    with TemporaryDirectory() as tmp:
        for i,path in enumerate(paths):
            path=Path(path)
            digest=sha256(path.read_bytes()).hexdigest()
            doc='s'+str(i+1)
            def add(page,image,observations):
                sheets.append(observe(page,image,digest,observations=observations))
                if supplement is not None:
                    supplement(sheets[-1], image)
            ext=path.suffix.lower()
            if ext in ('.uvtt','.dd2vtt','.df2vtt'):
                image,obs=sources.load_uvtt(path)
                with image:
                    add(dict(doc=doc,page=1,lines=[]),image,obs)
            else:
                for page in extract.extract(path,doc,tmp):
                    if not page.get('image'):
                        raise ValueError('expected an original raster, PDF or Universal VTT drawing')
                    with Image.open(page['image']) as image:
                        obs=sources.pdf(path,page['page'],image.size) if ext=='.pdf' else None
                        add(page,image,obs)
            if digest!=sha256(path.read_bytes()).hexdigest():
                raise ValueError('source changed during read')
    return propose(sheets)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sources',nargs='+',type=Path)
    parser.add_argument('--out',required=True,type=Path)
    args=parser.parse_args()
    result=read(args.sources)
    with args.out.open('x') as stream:
        json.dump(result,stream,allow_nan=False,separators=(',',':'))
