"""Outline-first control. No publisher input, reference labels or campaign data."""
import json
import sys
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.atlas63 import grid, intake, outlines
from atlas63_ink import drawing
from atlas63_surfaces import fixture
from PIL import Image
import numpy as np

def check():
    holes=np.zeros((90,150),bool)
    holes[2:75,2:92]=True
    holes[20:60,20:60]=False
    holes[30:45,30:45]=True
    holes[5:75,122:140]=True
    rings=json.loads(json.dumps(outlines._rings(holes)))
    assert sum(r['parent']<0 for r in rings)==3
    assert np.array_equal(outlines._fill([150,90],rings),holes)
    page=dict(doc='control',page=1,lines=[])
    art=drawing()
    with patch.object(grid,'calibrate',return_value=dict(grid=None,holds=['grid unknown'])):
        saved=intake.observe(page,Image.fromarray(art),'synthetic')
        assert 'surface' not in saved and intake.propose([saved])['plan'] is None
    geometry=json.loads(json.dumps(saved['outline'],allow_nan=False))
    mask=outlines._fill(geometry['size'],geometry['polygons'])
    assert mask[155,120] and mask[250,390] and mask[200,505] and not mask[241,568]
    with patch.object(outlines,'propose',side_effect=AssertionError('repeated image analysis')):
        for pitch in (20,40):
            g=dict(x=5,y=0,dx=pitch,dy=pitch,cols=720//pitch,rows=480//pitch)
            cells=outlines.project(art,g,geometry)
            assert cells['rows'][155//pitch][115//pitch]=='.'
            assert cells['rows'][0][0]=='#'
    flat=fixture(25,248,166)
    a=intake.observe(page,Image.fromarray(flat),'synthetic')
    result=intake.propose([a])
    assert result['plan'] and a['calibration']['grid']==dict(x=10,y=10,dx=20,dy=20,cols=10,rows=8)
    assert sum(row.count('.') for row in a['surface']['rows'])==46
    assert len(result['plan']['walls'])==5
    assert a['surface']['rows'][3][6]=='.' and a['surface']['rows'][5][3]=='#'
    blank=intake.observe(page,Image.new('RGB',(220,180),'white'),'synthetic')
    assert not blank['outline'] and not intake.propose([blank])['plan']
    measured=dict(source='strokes',rms_px=1.4)
    assert grid._bounded_axis((97.,100.2,13),measured,1500)==(0,100,15)
    assert grid._bounded_axis((12.,100.,14),measured,1500)==(12.,100.,14)
    print('Contours, gridless hold, two projections, clearance, 46 cells, 5 walls, refusal and margins passed')

if __name__=='__main__':
    check()
