"""Synthetic reference-only panel crop, inverse and ownership checks."""
import sys
from pathlib import Path
from copy import deepcopy
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from campaign.panel_review31 import assemble
im=dict(unit='sample',source='a'*64,raster='b'*64,page='c'*64,size=[256,512])
ix=dict(authority='citation-only',permissions=[],revision='d'*64,
        plates={'f':dict(im,role='survey',region='r')},scopes={'1':dict(region='r',figures=['f'])},
        approved={'a':dict(unit='p',source='e'*64,identity='box',figure='f',scope='1')},
        holds={'b':dict(unit='p',source='e'*64,identity='roof',reason='multiple',scope='1')})
box=dict(plate='f',kind='plan',north='up',legend=5)
boxes=[dict(box,id='a',crop=[1,2,200,110]),dict(box,id='b',crop=[0,110,220,300]),dict(box,id='c',crop=[2,300,221,490],kind='context',legend=None)]
p=[dict(tag='b',frame=z,pixel=[3.5,y],patch='f'*64) for z,y in [('a',50),('b',110)]]
case=[ix,{'f':im},boxes,p]
result=assemble(*case)
assert result['references']['a']['status']=='unlocated'
assert result['references']['b']['status']=='repeated'
assert [x['local'] for x in result['references']['b']['observations']]==[[2.5,48],[3.5,0]]
assert all(not b['measured'] and not b['permissions'] for b in result['frames'].values())
assert not result['permissions']
bad=[
 lambda r:r[0].update(permissions=['play']),lambda r:r[0]['holds']['b'].update(identity='box'),
 lambda r:r[1]['f'].update(source='0'*64),lambda r:r[1]['f'].update(raster='0'*64),
 lambda r:r[1]['f'].update(page=''),lambda r:r[2][1].update(crop=[0,99,270,400]),
 lambda r:r[2][1].update(id='a'),lambda r:r[2][1].update(legend=False),
 lambda r:r[2][1].update(north='clockwise'),lambda r:r[2][1].update(allow=True),
 lambda r:r[3][0].update(tag='other'),lambda r:r[3][0].update(pixel=[1,110]),
 lambda r:r[3][0].update(pixel=[1,float('nan')]),lambda r:r[3][1].update(frame='c',pixel=[6,470]),
 lambda r:r[3][1].update(permit=True),lambda r:r[3].append(r[3][0]),lambda r:r[0]['scopes']['1'].update(region='s')]
for change in bad:
    args=deepcopy(case);change(args)
    try:assemble(*args)
    except ValueError:continue
    raise AssertionError('Malformed panel accepted')
print('PASS two panels, separate illustration and one repeated identity. Top-left crop inverses preserve fractional measurements.')
print('PASS',len(bad),'invalid permissions, coordinates, duplicate marks, ownership or source pins rejected. No grants.')
