"""Reconcile area-local names and reader continuity. Only emit checked totals."""
from collections import Counter
from copy import deepcopy
import json
from pathlib import Path
import subprocess
import sys
import traceback

HERE=Path(__file__).resolve()
ROOT=HERE.parents[2]
sys.path[:0]=[str(ROOT/'campaign/production-source'),str(ROOT)]
import seam_review as sr


def check():
    if not __debug__:
        raise RuntimeError()
    audit=sr.Review()
    assert audit.revision=='19678fe9bf0f329f71a3843fe2bee1ba03e8b34bfad4cf6b6ccbaac621e37114'
    area,intro,geometry,docs=sr.inputs()
    study=docs[0]
    totals=Counter()
    def deny(category,fn,*args):
        try:
            fn(*args)
        except ValueError:
            totals[category]+=1
        else:
            raise AssertionError()
    # Rebuild the ordered pairs independently from the two-way reader.
    ordered=set()
    for r in area['routes']:
        assert r['back']
        ordered.add((r['id'],r['from'],r['to']))
        ordered.add((r['id'],r['to'],r['from']))
    assert len(ordered)==10 and ordered==set(audit.directions)
    places=lambda a,n:audit.inspect(a['digest'],'places',n)
    all_local=set()
    overlap=Counter()
    for kind in sr.TYPES:
        left,right=[{r['id']:r for r in x[kind]} for x in (area,intro)]
        for a,entries in [(area,left),(intro,right)]:
            for n in entries:
                t=audit.inspect(a['digest'],kind,n)
                assert t['permissions']==[] and t['identity'] not in all_local
                all_local.add(t['identity'])
        for n in left.keys()&right.keys():
            overlap[kind]+=1
            if kind=='events':
                assert left[n]['fact']!=right[n]['fact']
            assert left[n]!=right[n]
    assert overlap=={'places':1,'events':2} and len(all_local)==107
    pairs={}
    for k,s,t in sorted(ordered):
        first,last=places(area,s),places(area,t)
        route=audit.inspect(area['digest'],'routes',k)
        claim=audit.observe(first,route,last)
        assert claim['scope']=='reader-comparison-only' and claim['permissions']==[]
        assert claim['distance'] is None and claim['tactical'] is False
        pairs[claim['stamp']]=claim['opposite']
        for slot,ticket in enumerate((first,route,last)):
            for corrupt in (dict(revision=''),dict(identity=''),dict(permissions=['travel']),
                            dict(area=intro['digest']),dict(distance=1),dict(kind='facts')):
                trial=[first,route,last]
                trial[slot]={**ticket,**corrupt}
                deny('tickets',audit.observe,*trial)
        deny('directions',audit.observe,last,route,last)
        deny('directions',audit.observe,route,first,last)
        deny('directions',audit.observe,first,route,None)
        for r in area['routes']:
            if r['id']!=k:
                deny('directions',audit.observe,first,audit.inspect(area['digest'],'routes',r['id']),last)
        for j,local in ((0,s),(2,t)):
            if local==area['entry']:
                other=places(intro,local)
                trial=[first,route,last]
                trial[j]=other
                deny('foreign',audit.observe,*trial)
                trial[j]={**other,'area':area['digest']}
                deny('foreign',audit.observe,*trial)
    assert len(pairs)==10 and all(k!=v and pairs[v]==k for k,v in pairs.items())
    assert totals['foreign']==20
    deny('directions',audit.inspect,area['digest'],'routes',geometry['blocked']['key'])
    for change in (dict(displayOnly=False),dict(feet=1),dict(center=[]),dict(p=[]),dict(q=[]),
                   dict(to=study['edges'][0]['from'])):
        trial=deepcopy(study)
        trial['edges'][0].update(change)
        deny('geometry',sr.edges,area,geometry,trial)
    deny('geometry',sr.edges,area,geometry,{**study,'edges':study['edges'][:-1]})
    deny('geometry',sr.edges,area,geometry,{**study,'permissions':['travel']})
    for change in (dict(floor=area['entry']),dict(key=area['routes'][0]['id'])):
        trial=deepcopy(geometry)
        trial['blocked'].update(change)
        deny('geometry',sr.edges,area,trial,study)
    # Neither a neighboring panel nor a partition can fill a missing seam.
    for index,section,change in [(3,'grids',dict(surveyed=True)),(3,'grids',dict(elevation=0)),
            (2,'holds',dict(permissions=['travel'])),(4,'parts',dict(passages=[{}])),
            (4,'parts',dict(landings=[{}]))]:
        trial=deepcopy(docs)
        next(iter(trial[index][section].values())).update(change)
        deny('register',sr.source_review,geometry,trial)
    trial=deepcopy(docs)
    next(iter(trial[4]['parts'].values()))['index']['seams'].append({})
    deny('register',sr.source_review,geometry,trial)
    for i in range(len(docs)):
        trial=deepcopy(docs)
        trial[i]['permissions']=['travel']
        deny('register',sr.source_review,geometry,trial)
    rows=audit.citations['rows']
    counts=Counter(v['status'] for v in rows.values())
    assert counts=={'inferred':108,'staged':26,'external-seam':4,'reader-only':4,'discovery-required':2}
    assert audit.citations['counts']=={'bounded subwindow':28,'existing frame':23,'panel grid':6}
    assert [sum(v.values()) for v in audit.citations['frameTypes']]==[6,1]
    for k,v in rows.items():
        back=rows[v['other']]
        assert not v['permissions'] and k!=v['other'] and back['other']==k
        assert back['grids']==v['grids'][::-1] and back['evidence']==v['evidence'][::-1]
    payload=dict(area=area,intro=intro,blocked=geometry['blocked'],edges=list(audit.directions.values()))
    result=subprocess.run(['node',HERE.with_suffix('.cjs')],cwd=ROOT,input=json.dumps(payload).encode(),
                          capture_output=True,timeout=45)
    if result.returncode:
        import re
        marker=re.fullmatch(rb'STOP ([0-9,]+)\s*',result.stderr)
        if marker:
            print('Reader failure at lines',marker[1].decode())
        raise AssertionError()
    assert not result.stderr
    observed=json.loads(result.stdout)
    expected=dict(plays=4,actions=96,foreign=60,denied=50,retained=4,opens=36,edges=48,
                  returns=24,signals=2,records=24,visits=20,blocked=4,stale=96,pending=8,grants=0)
    assert observed==expected and all(type(n) is int for n in observed.values())
    print('PASS revision',audit.revision)
    print('PASS 107 scoped identities across two area digests. One place and two event spellings recur.')
    print('PASS 57 original placements by frame classification only.',json.dumps(dict(audit.citations['counts']),sort_keys=True))
    print('PASS all 144 held directional obligations paired.',json.dumps(dict(counts),sort_keys=True))
    print('PASS 10 reversible local observations.',sum(totals.values()),'rejections.',json.dumps(dict(totals),sort_keys=True))
    print('PASS isolated reader histories.',json.dumps(observed,sort_keys=True))
    print('HOLD two regional links. No added campaign transitions, vertical access, tactical costs or occupancy.')

if __name__=='__main__':
    try:
        check()
    except Exception as exc:
        print('STOP',type(exc).__name__,[f.lineno for f in traceback.extract_tb(exc.__traceback__)])
        sys.exit(1)
