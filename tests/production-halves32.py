"""Check that a print square stays intact at every split, including narrow frames."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from campaign.grid_partition31 import ten_foot_windows
from campaign.panel_axes31 import native_fit

def example(w,h):
    x=[7+31*i for i in range(w+1)]
    y=[18+31*i for i in range(h+1)]
    spans=[[62,20],[93,30]]
    dims=[x[-1]+3,y[-1]+4]
    f=native_fit('a',dims,x,y,'right',10,spans)
    return dict(frame=f,dimensions=dims,observed=dict(x=x,y=y,independent=spans),
                permissions=[],surveyed=False,elevation=None)

for w,h,count in [(2,2,1),(8,8,1),(9,7,2),(8,19,3),(17,9,6)]:
    result,cells=ten_foot_windows('a',example(w,h))
    assert len(result['parts'])==count and not result['seams'] and not result['permissions']
    assert len({(*c['tile'],*c['local']) for c in cells.values()})==4*w*h
    for (x,y,i,j),cell in cells.items():
        assert cell['native']==[7+31*(x+.25+.5*i),18+31*(y+.25+.5*j)]
        assert cell['tile']==cells[x,y,0,0]['tile']
g=example(9,7)
for bad in [dict(elevation=0),dict(surveyed=True),dict(permissions=['travel']),dict(rows=[]),
            dict(dimensions=[0,0]),dict(frame=dict(g['frame'],feet=5)),
            dict(frame=dict(g['frame'],extent=[18,14])),
            dict(observed=dict(g['observed'],independent=[[66,20],[93,30]]))]:
    try: ten_foot_windows('a',g|bad)
    except ValueError: continue
    raise AssertionError('Invalid survey')
print('PASS five window layouts including both minimum and overflow, unique ownership and eight refusal cases.')
