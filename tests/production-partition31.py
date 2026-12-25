"""Synthetic authoring examples for unoccupied window boundaries."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from campaign.grid_partition31 import partition
from campaign.panel_axes31 import native_fit


def example(w,h):
    x = [10+15*i for i in range(w+1)]
    y = [20+15*i for i in range(h+1)]
    spans = [(30,10),(60,20)]
    obs = dict(x=x,y=y,independent=spans)
    dims = [x[-1]+1,y[-1]+1]
    fit = native_fit('a',dims,x,y,'left',5,spans)
    return dict(dimensions=dims,frame=fit,observed=obs,surveyed=False,permissions=[],elevation=None)


for w,h,n in [(3,3,1),(16,16,1),(17,16,2),(17,18,4),(35,49,12)]:
    result,cells=partition('a',example(w,h))
    assert len(result['parts'])==n and len(cells)==w*h
    assert not result['seams'] and not result['surveyed']
    assert len({(tuple(tile),local) for tile,local in cells.values()})==w*h
g=example(17,16)
for bad in [dict(permissions=['go']),dict(elevation=0),dict(surveyed=True),
            dict(dimensions=[100,100]),dict(frame=dict(g['frame'],feet=10)),
            dict(frame=dict(g['frame'],extent=[18,16])),
            dict(frame=dict(g['frame'],origin=[20,20])),
            dict(observed=dict(g['observed'],independent=[(12,10),(60,20)]))]:
    try: partition('a',g|bad)
    except ValueError: continue
    raise AssertionError('Unexpected unsurveyed grid')
print('PASS five synthetic pre-survey inventories, eight refusals, no invented cells or routes.')
