"""Check the independent restricted intro annotations against allowed PDF spans."""
from pathlib import Path
import sys
from hashlib import sha256
import json
import os
import subprocess
import tempfile

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path[:0]=[str(ROOT),str(ROOT/'campaign/production-source')]
import guide as g
from pypdf import PdfReader

PIN='96d041ec20bc8c91737a70ecd669a881e2c1a477daa203607ab0a689ec1d2a59'
EXTENSION='ff945bca178d51ab8c131e8e57f47a2c45f81d4ffef304e222a9ec88a2c000b5'


def run():
    private=g.WORK/'introductory-review.json'
    g.src.ensure_private(private)
    assert g.digest(private)==PIN
    doc=g.read(private)
    boundary_file=g.WORK/'introductory-boundaries.json'
    g.src.ensure_private(boundary_file)
    assert g.digest(boundary_file)==EXTENSION
    boundaries=g.read(boundary_file)
    previous=g.read(g.WORK/'intro.json')
    assert doc['revision']==previous['revision']
    queue,register,index,baseline=g.sources()
    pages=g.read(g.WORK/'citations.json')['units']
    refs=[x['proof'] for t in ['objects','places','actions','items','secrets'] for x in doc[t]]
    refs.extend(doc['actors'][k] for k in ['arrival','proof'])
    refs.extend(x for k,x in doc['rules'].items() if k.endswith('Proof'))
    refs.extend(boundaries['contents']+boundaries['passage']['proof']+boundaries['encounter']['proof'])
    book=Path(g.read(g.SOURCE/'manifest.json')['sources'][0]['locator'])
    assert g.digest(book)==queue['source']
    pdf=PdfReader(book)
    verified={}
    for ref in refs:
        n=ref['pdf']
        u=pages[f'u.pdf{n:03}']
        assert u['status']=='review-only' and register['units'][u['id']]['review']!='reserved.setup'
        if n not in verified:
            raw=pdf.pages[n-1].extract_text().replace('\xad\n','').replace('\xad','')
            assert sha256(raw.encode()).hexdigest()==u['pin']
            verified[n]=' '.join(raw.split())
        if ref.get('map'):
            assert ref['hash']==u['pin'] and u['figures']
            continue
        left,right=ref['start'],ref['end']
        assert ref['pin']==u['pin'] and 0<=left<right<=len(verified[n])
        assert sha256(verified[n][left:right].encode()).hexdigest()==ref['text']
    summary=dict(sourceReferences=len(refs),reopenedUnits=len(verified),reservedUnits=0)
    p=subprocess.run(['node',HERE/'introductory.cjs'],input=PIN+EXTENSION,capture_output=True,text=True,timeout=120)
    if p.returncode:
        import re
        codes=re.findall(r'introductory\.cjs:\d+:',p.stderr)
        raise SystemExit('Intro reader test failed '+','.join(codes))
    summary.update(json.loads(p.stdout))
    assert all(type(n) is int and n>=0 for n in summary.values())
    assert summary['integratedCircuits']==2 and summary['routes']==64
    assert summary['inventoryDeltas']==144 and summary['tacticalEntries']==5
    assert summary['accepted']==summary['duplicates']==summary['occupancyAudits']
    assert summary['leakControls']==96 and summary['externalCold']==9
    assert summary['runtimeApprovals']==summary['physicalCrossingsGranted']==0
    if '--receipt' in sys.argv or '--verify-receipt' in sys.argv:
        # Store a restricted map from the source inventory to the exact
        # reproducible controls, never underlying page text or play state.
        maps=g.P/'production-maps'
        location_index=g.read(maps/'intro.json')
        stage=g.read(maps/'intro.andnd')
        assert location_index['digest']==stage['digest']==doc['area']
        assert {p['id'] for p in previous['places']}=={r['id'] for r in location_index['places']}
        matrix=[]
        for place in previous['places']:
            k=place['id']
            ids={field:place[field] for field in
                 ('people','roles','cases','objects','events','items','secrets','encounters')}
            assert len(place['coverage'])==4
            for origin,category in [('cases','actions'),('items','items'),('events','events'),
                                    ('objects','objects'),('secrets','secrets')]:
                assert sorted(ids[origin])==sorted(x['id'] for x in doc[category] if x['place']==k)
            matrix.append(dict(place=k,anchor=g.checksum(next(a for a in location_index['places']
                if a['id']==k)),coverage=place['coverage'],records=ids,
                approaches=[edge['id'] for edge in previous['routes'] if k in (edge['from'],edge['to'])]))
        assert sum(len(x['approaches']) for x in matrix)==32
        assert sum(sum(map(len,x['records'].values())) for x in matrix)==summary['assignments']
        receipt=dict(authority='review-only',reference=PIN,boundary=EXTENSION,
                     revision=doc['revision'],stage=doc['area'],results=g.checksum(summary),matrix=matrix,
                     landmarks=g.digest(maps/'landmarks.json'),
                     trials=g.digest(g.INTRO/'consequence.json'),
                     controls=[g.digest(HERE/name) for name in ['route-matrix.cjs','introductory.cjs']],
                     adapter=[g.digest(ROOT/'campaign/production-source'/name)
                              for name in ['introductory.cjs','introductory-boundaries.cjs','placement.cjs']])
        out=g.WORK/('introductory-receipt-'+g.checksum(receipt)+'.json')
        if '--receipt' in sys.argv and '--verify-receipt' not in sys.argv and not out.exists():
            with tempfile.NamedTemporaryFile(dir=g.WORK,prefix='introductory-',delete=False) as f:
                f.write(g.encode(receipt))
                f.flush()
                os.fsync(f.fileno())
            try:
                os.link(f.name,out)
            finally:
                Path(f.name).unlink()
        g.src.ensure_private(out)
        assert g.read(out)==receipt
    print(json.dumps(summary,sort_keys=True))


if __name__=='__main__':
    try:
        run()
    except Exception as ex:
        tb=ex.__traceback__
        while tb.tb_next:
            tb=tb.tb_next
        raise SystemExit('Intro evidence failed at line '+str(tb.tb_lineno)) from None

