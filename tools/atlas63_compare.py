"""Read-only score of first attempts against independent, partial center labels.

Run from the project root. No inference or fitting. Only totals enter the report.
"""
from collections import Counter
from hashlib import sha256
from pathlib import Path
from math import floor
import json
import sys

read=lambda p: json.loads(p.read_bytes())
digest=lambda p: sha256(p.read_bytes()).hexdigest()

def grade(m, private, originals, lock, refs, *, baseline):
    key=m['id']
    run=private/key/'first'
    lab=originals/'reference'/(key+'.txt')
    assert digest(lab)==refs[key]['referenceSHA'] and digest(originals/m['file'])==m['sha']
    labels=lab.read_text().splitlines()
    assert len(labels)==m['rows'] and all(len(row)==m['cols'] and set(row)<=set('.#?') for row in labels)
    result=read(run/'result.json')
    assert result['engine']==lock['engine'] and result['sources']==[m['sha']]
    assert digest(run/'observations.json')==result['observationHash']
    s,=read(run/'observations.json')['sheets']
    assert s['source']['size']==[m['cols']*m['pitch'],m['rows']*m['pitch']]
    g=s['calibration']['grid']
    totals=Counter()
    points={}
    reasons=Counter()
    surface=s.get('surface') or {}
    rows=surface.get('rows') or []
    if rows:
        assert g and len(rows)==g['rows'] and all(len(row)==g['cols'] for row in rows)
    evidence=surface.get('evidence',{})
    for r,line in enumerate(labels):
        for c,tag in enumerate(line):
            if g:
                i=floor(((r+.5)*m['pitch']-g['y'])/g['dy'])
                j=floor(((c+.5)*m['pitch']-g['x'])/g['dx'])
            inside=bool(g and 0<=i<g['rows'] and 0<=j<g['cols'])
            proposed=inside and bool(rows) and rows[i][j]=='.'
            if inside:
                assert (i,j) not in points, 'alias, use a polygon-area comparison'
                points[i,j]=tag
            else:
                totals['outsideEstimatedExtent']+=1
            if tag=='?':
                totals['uncertainFloor' if proposed else 'uncertainOther']+=1
            elif tag=='.':
                totals['hit' if proposed else 'missed']+=1
                if not proposed:
                    if not inside:
                        reasons['outsideExtent']+=1
                    elif not rows:
                        reasons['noCandidate']+=1
                    elif not baseline and 'coveragePct' not in evidence:
                        reasons['unresolvedCoverage']+=1
                    elif not baseline:
                        coverage=evidence['coveragePct'][i][j]
                        center=evidence['centerPct'][i][j]
                        reasons['noCoverage' if not coverage and not center else
                                'offCenter' if not center else 'partialCenter' if center<100 else
                                'fullCenter']+=1
                    else:
                        k=evidence['gridVotes'][i][j]
                        b=evidence['wallVotes'][i][j]
                        dark=evidence['darkCoveragePct'][i][j]
                        support=k>=2 or (k>=1 and b>=1) or b>=3
                        reasons['both' if not support and dark>=58 else
                                'insufficientEdges' if not support else 'dark' if dark>=58 else 'other']+=1
            else:
                totals['falseFloor' if proposed else 'correctlyExcluded']+=1
    n=totals['hit']
    assert n+totals['missed']==refs[key]['floor']
    assert totals['falseFloor']+totals['correctlyExcluded']==refs[key]['excluded']
    def percent(num,den):
        return round(100*num/den,1) if den else None
    out=dict(labelCounts=refs[key],status=result['status'],compiled=result.get('compiled',False),
             observationHash=result['observationHash'],readerElapsedSeconds=result['seconds'],
             grid=g,predictedCells=result.get('cells',0),uncertainReader=len(surface.get('uncertain',[])),
             totals=totals,missedDiagnostics=reasons,
             floorRecall=percent(n,refs[key]['floor']),floorPrecision=percent(n,n+totals['falseFloor']),
             regions=len(result.get('regions',[])),reachable=result.get('journey',{}).get('reachable',0),
             largest=max(result.get('regions') or [0]),doorEdges=result['sheets'][0].get('doorEdges',0),
             stairEnds=result['sheets'][0].get('stairEnds',0),holds=len(result['holds']),
             providerCalls=result['providerCalls'])
    if not baseline:
        out['mode']=evidence.get('mode')
    if result.get('journey'):
        assert s['calibration']['rotation'] in (None,0) and s['calibration']['feet'] in (None,5)
        assert g and rows
        if baseline:
            assert len(points)==g['rows']*g['cols']
        def tag_at(p):
            i,j=p
            assert 0<=i<g['rows'] and 0<=j<g['cols']
            return points.get(p,'?')
        trip=read(run/'journey.json')
        seq=[(south,g['cols']-1-west) for _,south,west in trip['path']]
        exact=Counter(tag_at(p) for p in set(seq))
        out['route']=dict(steps=len(seq)-1,distinct=len(set(seq)),floor=exact['.'],unscored=exact['?'],
                          excluded=exact['#'],roundTrip=trip['roundTrip'],replay=trip['replay'])
        out['doorEdgesTouchingExclusion']=sum(any(tag_at(tuple(d[end]))=='#' for end in ('a','b'))
                                              for d in s['passages']['doors'])
        out['stairEndsOnExclusion']=sum(tag_at(tuple(d['at']))=='#' for d in s['passages']['stairs'])
    return out

def aggregate(scores):
    totals = Counter()
    routes = Counter()
    for record in scores.values():
        totals.update(record['totals'])
        if 'route' in record:
            route = record['route']
            routes.update(route)
            routes['withExcluded'] += bool(route['excluded'])
            routes['withUnscored'] += bool(route['unscored'])
            routes['allKnownFloor'] += bool(route['distinct'] and route['floor'] == route['distinct'])
            routes['attempts'] += 1
    hit = totals['hit']
    def rate(other):
        den = hit + totals[other]
        return round(100*hit/den, 1) if den else None
    return dict(totals=totals, floorRecall=rate('missed'), floorPrecision=rate('falseFloor'),
                routes=routes, missingGrid=sum(not s['grid'] for s in scores.values()),
                noCandidate=sum(not s['predictedCells'] for s in scores.values()),
                compiled=sum(bool(s['compiled']) for s in scores.values()),
                held=sum(bool(s['holds']) for s in scores.values()))


def main(old, original, new, output):
    if not __debug__:
        raise RuntimeError('Pin checks require Python without optimization')
    dest = new / 'comparison.json'
    if dest.exists():
        raise FileExistsError(dest)
    before, after = (read(folder / 'freeze.json') for folder in (old, new))
    assert before['maps'] == after['maps'] and before['engine'] != after['engine']
    assert before['engine'] == after['previousEngine']
    assert digest(old / 'scores.json') == after['scoresSHA']
    assert digest(old / 'reference.json') == after['referenceSHA']
    assert digest(Path(__file__)) == after['evaluatorSHA']
    refs = read(old / 'reference.json')
    report = {}
    for name, folder, lock in [('old', original, before), ('new', output, after)]:
        scores = {m['id']: grade(m, folder, original, lock, refs, baseline=name == 'old')
                  for m in lock['maps']}
        assert len(scores) == len(lock['maps'])
        if name == 'old':
            assert scores == read(old / 'scores.json'), 'original score mismatch'
        report[name] = dict(engine=lock['engine'], scores=scores, aggregate=aggregate(scores))
    data = json.dumps(report, indent=2, allow_nan=False)
    with dest.open('x') as f:
        f.write(data + '\n')


if __name__ == '__main__':
    if len(sys.argv) != 5:
        sys.exit('usage: atlas63_compare.py OLD_PUBLIC_DIR OLD_PRIVATE_DIR NEW_PUBLIC_DIR NEW_PRIVATE_DIR')
    main(*map(Path, sys.argv[1:]))
