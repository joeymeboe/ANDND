"""Read-only postmortem. Never pass the rejected cells to reconciliation."""
from hashlib import sha256
import json
from pathlib import Path

root = Path('private/priority-pipeline/69/measure69')
read = lambda p: json.loads(p.read_bytes())
digest = lambda p: sha256(p.read_bytes()).hexdigest()
frozen = root/'frozen'
assert digest(frozen/'lock.json') == '9c2bd980f092e403b047046999be48798165491f7ec67e5ce6deaf2a43ae8d9f'
for p, h in read(frozen/'lock.json').items():
    assert digest(Path(p)) == h
trace = root/'execution/unseen/trace'
report = read(trace/'result.json')
assert report['status'] == 'held' and not (trace/'plan.json').exists()
assert digest(trace/'observations.json') == report['observationHash'] == digest(root/'first/unseen/trace/observations.json')
sheet, = read(trace/'observations.json')['sheets']
truth = read(frozen/'truth.json')
g = sheet['calibration']['grid']
assert g['x'] == g['y'] == 0 and g['dx'] == g['dy'] == truth['pitch']
evidence = sheet['surface']['evidence']
check = evidence['regionCheck']
raw = {(x,y) for group in check['withheld'].values() for y,x in group}
assert len(raw) == check['raw'] and not check['retained']
refs = {(x,y) for y,row in enumerate(truth['rows']) for x,t in enumerate(row) if t in '.+'}
links = {(tuple(a),tuple(b)) for a,b in truth['crossings']}
cuts = {tuple((x,y) for y,x in c['edge']) for c in evidence['crossings']['cuts']}
candidate = {(p,q) for p in raw for q in [(p[0]+1,p[1]),(p[0],p[1]+1)] if q in raw}
assert len(candidate) == evidence['crossings']['checked']
candidate -= cuts | {(b,a) for a,b in cuts}


def regions(points, pairs):
    adj = {p:set() for p in points}
    for a,b in pairs:
        adj[a].add(b)
        adj[b].add(a)
    sizes = []
    while adj:
        queue = [next(iter(adj))]
        for p in queue:
            if p in adj:
                queue.extend(adj.pop(p))
        sizes.append(len(set(queue)))
    return sorted(sizes,reverse=True)


print(json.dumps(dict(referenceRegions=regions(refs,links),heldRegions=regions(raw,candidate),
    heldReasons={k:len(v) for k,v in check['withheld'].items()}, floorHits=len(raw & refs),
    floorFalse=len(raw-refs), missed=len(refs-raw), thresholdMisses=sum(truth['rows'][y][x]=='+' for x,y in refs-raw),
    adjacentHits=len(candidate & links), adjacentFalse=len(candidate-links), adjacentMissing=len(links-candidate),
    admitted=0),indent=2))
