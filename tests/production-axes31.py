from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from campaign.panel_axes31 import world_axes,project
north={'up':[0,-2],'down':[0,2],'left':[-2,0],'right':[2,0]}
east={'up':[2,0],'down':[-2,0],'left':[0,-2],'right':[0,2]}
box=dict(crop=[15,22,100,100],measured=False,permissions=[])
for k in north:
    axes=world_axes(dict(box,north=k))
    for direction,want in [(north[k],[0,2]),(east[k],[2,0])]:
        p=[15+direction[0],22+direction[1]]
        assert project(axes,p)==want and project(axes,want,True)==p
assert world_axes(dict(box,north=None))['orientation']=='drawing-only'
for change in [dict(north='N?'),dict(permissions=['travel']),dict(measured=True),dict(crop=[5,6,2,2])]:
    try:world_axes(dict(box,north='up')|change)
    except ValueError:continue
    raise AssertionError('Ungrounded axis')
print('PASS eight cardinal axis checks, drawing-only orientation, four unsupported inputs rejected.')

from campaign.panel_axes31 import native_fit
import json
def trial(cols):
    return native_fit('floor',(120,120),cols,[0,21,42,63,84,105],'up',5,[(20,5),(21,5)])
fit=trial([0,20,41,61,82,102])
assert fit['residual']==fit['tolerance']==3
assert json.loads(json.dumps(fit))==fit
for cols in [[0,20,41,61,82,101],[0,20.0,41,61,82,102],[0,20,41,65,82,102]]:
    try: trial(cols)
    except ValueError: continue
    raise AssertionError('Out-of-bounds or fractional raster')
print('PASS inclusive three-pixel bound, reject excess drift, fractional marks and invalid interior marks.')
