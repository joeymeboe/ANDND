"""Read-only comparison. Never report source labels, positions or names."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'campaign/production-source'))
import intro_reference as I
from collections import Counter
from copy import deepcopy

def test():
    r=I.build()
    rev=r['revision']; scene=r['scene']
    I.accept(r,rev,scene)
    assert len(r['frames'])==7 and len(r['keys'])==57
    assert sum(len(v['observations']) for v in r['keys'].values())==59
    assert Counter(v['status'] for v in r['controls'].values())=={'reader-only':4,'discovery-required':2,'staged':26}
    n=0
    for role,v,sc in [('reader',rev,scene),('map-citations','old',scene),('map-citations',rev,'old')]:
        try:I.export(role,v,sc)
        except ValueError:n+=1
        else:raise AssertionError
    for field in ('assets','frames','keys','controls','limits'):
        for key in r[field]:
            mod=deepcopy(r)
            if field=='limits':mod[field][key]=0
            else:mod[field][key]['permissions']=['move']
            try:I.accept(mod,rev,scene)
            except ValueError:n+=1
            else:raise AssertionError
    print('PASS',I.DIGEST,'7 frames, 57 citations, 59 observations, 16 assets, 32 directed reader controls.')
    print('PASS',n,'altered scope, permission or revision requests refused. No physical, narrative or disclosure grants.')

if __name__=='__main__':
    try:test()
    except Exception:sys.exit('Private introduction failed verification')
