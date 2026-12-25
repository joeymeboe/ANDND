"""Offline scorer for a completed trace with an independent ASCII tile reference.

The reference format uses . - | for floors/corridors, + = for doors, # for
walls and space for void. The printed square grid starts at the PNG origin
and spans the image width. A footer is permitted. No engine imports.
"""
import argparse
from collections import Counter
from hashlib import sha256
import json
import math
from pathlib import Path
from PIL import Image


def score(source, attempt, lock):
    def get(f):
        return json.loads((attempt/f).read_bytes())
    def digest(f):
        return sha256(f.read_bytes()).hexdigest()
    for f,value in lock['sources'].items():
        if digest(source/f)!=value:
            raise ValueError('source mismatch')
    run=get('result.json')
    ticket=get('attempt.json')
    if (ticket['engine']!=lock['engine'] or run['engine']!=ticket['engine'] or
        run['sources']!=ticket['sources'] or ticket['sources']!=[lock['sources'][lock['input']]] or
        digest(attempt/'observations.json')!=run['observationHash']):
        raise ValueError('attempt mismatch')
    ref=source/'reference'
    rows=(ref/'dungeon.txt').read_text().splitlines()
    meta=(json.loads((ref/'dungeon.json').read_text())
          if 'reference/dungeon.json' in lock['sources'] else None)
    h,w=(meta['gridHeight'],meta['gridWidth']) if meta else (len(rows),len(rows[0]))
    if len(rows)!=h or any(len(row)!=w or set(row)-set(' #.-|+=') for row in rows):
        raise ValueError('unrecognized ASCII reference')
    floor={(i,j) for i,row in enumerate(rows) for j,c in enumerate(row) if c in '.-|+='}
    doors={(i,j) for i,j in floor if rows[i][j] in '+='}
    if meta and doors!={(d['position']['y'],d['position']['x']) for d in meta['doors']}:
        raise ValueError('door reference disagreement')
    def pairs(points):
        return {(p,q) for p in points for q in [(p[0]+1,p[1]),(p[0],p[1]+1)] if q in points}
    edges=pairs(floor)
    remaining=set(floor)
    components=[]
    while remaining:
        region=[remaining.pop()]
        for i,j in region:
            for q in [(i-1,j),(i+1,j),(i,j-1),(i,j+1)]:
                if q in remaining:
                    remaining.remove(q)
                    region.append(q)
        components.append(set(region))
    with Image.open(source/lock['input']) as image:
        pitch,residue=divmod(image.width,w)
        footer=image.height-h*pitch
        if residue or pitch<1 or footer<0:
            raise ValueError('cannot establish native tile centers')
        px=image.convert('RGB')
        # Establish that PNG, text and JSON describe the same map. Colors are
        # inferred here only for correspondence, never passed to the reader.
        def color(i,j):
            return px.getpixel((j*pitch+pitch//2,i*pitch+pitch//2))
        categories={}
        for i,row in enumerate(rows):
            for j,ch in enumerate(row):
                group='door' if ch in '+=' else 'floor' if ch in '.-|' else ch
                if categories.setdefault(color(i,j),group)!=group:
                    raise ValueError('color/label disagreement')
    sheet,=get('observations.json')['sheets']
    grid=sheet['calibration']['grid']
    def tile(r,c):
        return (math.floor((grid['y']+(r+.5)*grid['dy'])/pitch),
                math.floor((grid['x']+(c+.5)*grid['dx'])/pitch))
    def compare(predicted,actual):
        tp=sum((Counter(predicted)&Counter(actual)).values())
        return dict(reference=len(actual),predicted=len(predicted),correct=tp,extra=len(predicted)-tp,
                    missed=len(actual)-tp)
    predicted=[];thresholds=[];links=[];represented=[];path=[];reachable=set()
    if grid:
        predicted=[tile(r,c) for r,row in enumerate(sheet['surface']['rows']) for c,v in enumerate(row) if v=='.']
        thresholds=[tile(*p) for p in {tuple(d['at']) for d in sheet['passages']['doors'] if 'at' in d}]
    separate=None
    if 'geometry' in run:
        geo=get(run['geometry'])
        if sheet['calibration']['rotation'] not in (None,0) or sheet['calibration']['feet'] not in (None,5):
            raise ValueError('unscaled, north-up draft required for tile-based path scoring')
        def native(p):
            return tile(p[1],grid['cols']-1-p[2])
        represented=[native(c['at']) for p in geo['places'].values() for c in p['cells']]
        adj={}
        for edge in geo['edges']:
            a,b=tuple(edge['at']),tuple(edge['landing'])
            adj.setdefault(a,[]).append(b)
            if a<b:
                links.append(tuple(sorted([native(a),native(b)])))
        queue=[tuple(geo['entry'])]
        seen=set(queue)
        for p in queue:
            for q in adj.get(p,[]):
                if q not in seen:
                    seen.add(q)
                    queue.append(q)
        reachable={native(p) for p in seen}
        if (attempt/'journey.json').exists():
            path=[native(at) for at in get('journey.json')['path']]
        if (attempt/'separate-journey.json').exists():
            trip=get('separate-journey.json')
            second=[native(at) for at in trip['path']]
            separate=dict(steps=trip['steps'],replay=trip['replay'],roundTrip=trip['roundTrip'],
                          outsidePrimary=all(at not in reachable for at in second),
                          invalidSteps=sum(tuple(sorted([a,b])) not in edges for a,b in zip(second,second[1:])))
    return dict(engine=run['engine'],observationHash=run['observationHash'],status=run['status'],
        measuredSeconds=run['seconds'],providerCalls=run['providerCalls'],
        reference=dict(cols=w,rows=h,pitch=pitch,footerPx=footer,matchedCenters=w*h,
                       regions=sorted(map(len,components),reverse=True)),
        regions=run.get('regions'),reachableMatchesRegion=reachable in components,separate=separate,
        inferredGrid=grid,surfaces=compare(predicted,floor),thresholdTiles=compare(thresholds,doors),
        compilerCells=compare(represented,floor),cardinalLinks=compare(links,edges),
        reachableCells=compare(reachable,floor),walk=run.get('journey'),
        invalidSteps=sum(tuple(sorted([a,b])) not in edges for a,b in zip(path,path[1:])) if path else None,
        holds=run['holds'])


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    for name in ('source','attempt','lock','output'):
        ap.add_argument(name,type=Path)
    args=ap.parse_args()
    result=score(args.source,args.attempt,json.loads(args.lock.read_text()))
    with args.output.open('x') as f:
        json.dump(result,f,indent=2)
        f.write('\n')
    print(json.dumps(result))
