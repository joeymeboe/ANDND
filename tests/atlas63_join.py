"""Cross the source/geometry/route boundary with two tiny offline sheets."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.atlas63 import intake, passages
import numpy as np

def sheet(i, text):
    area=dict(rows=['..','..'],walls=[[[0,0],[0,1]]] if i==1 else [])
    label=dict(text=text, box=[25,25,35,35])
    links=passages.detect(np.full((40,40,3),240,np.uint8),
        dict(x=0,y=0,dx=20,dy=20,rows=2,cols=2),area,[label])
    return dict(id='f'+str(i),surface=area,calibration=dict(feet=5,height=i,rotation=0,holds=[]),
        entries=[dict(at=[0,0])] if i==1 else [],holds=[],marks={'mark-A':[0,0]},passages=links)

a,b=sheet(1,'Stairs A up 15 ft · LOS 10 ft'),sheet(2,'Stairs A down')
s=intake.propose([a,b])
assert not s['holds'] and len(s['plan']['stairs'])==2, s
assert all(t['feet']==15 and t['shotFeet']==10 for t in s['plan']['stairs'])
assert not intake.propose([sheet(1,'Stairs A up'),b])['plan']['stairs']
assert not intake.propose([sheet(1,'locked stairs A up 15 ft'),b])['plan']['stairs']
print(json.dumps(s['plan']))
