"""Offline artificial controls for passage detection and cross-sheet matching."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.atlas63.passages import detect, pair
import numpy as np


def line(text,x,y):
    return dict(text=text,box=[x-4,y-4,x+4,y+4])


grid = dict(x=5,y=5,dx=40,dy=40,rows=3,cols=3)
surface = dict(rows=['...']*3,walls=[[[1,0],[1,1]]])
rgb = np.full((130,130,3),255,np.uint8)
rgb[45:85,43:48] = 0
assert not detect(rgb,grid,surface)['doors']
rgb[50:80,39:52] = 0
rgb[53:77,41:50] = 255
rgb[92:120:5,91:119] = 0
for transpose in (False,True):
    image = rgb.transpose(1,0,2) if transpose else rgb
    edge = [[0,1],[1,1]] if transpose else [[1,0],[1,1]]
    layout = dict(surface,walls=[edge])
    result = detect(image,grid,layout)
    door, = result['doors']
    assert [door['a'],door['b']]==edge and door['open']
    stair, = result['stairs']
    assert stair['at']==[2,2] and stair['direction'] is None
    for marker,gate in [('locked','locked'),('S','hidden'),('one-way','one-way')]:
        label = line(marker,65,45) if transpose else line(marker,45,65)
        door, = detect(image,grid,layout,[label])['doors']
        assert gate in door['restrictions'] and not door['open']

assert not detect(rgb,grid,dict(surface,walls=[]))['doors'][0]['open']
assert not detect(rgb,grid,dict(surface,rows=['...','.#.','...']))['doors']
def sheet(name,z):
    return dict(detect(rgb,grid,surface,[line(name,104,104)]),elevation=z)

up,down = sheet('Stairs A up 15 ft',-20),sheet('DN A',0)
joined = pair([down,up])
assert joined['links']==[dict(label='A',a=[1,2,2],b=[0,2,2],length=15,unit='ft')], joined
for mates in ([up],[down,up,up],[up,up],[up,sheet('DN A',-21)],
              [up,sheet('DN B',0)],[up,sheet('DN A 10 m',0)],
              [up,sheet('locked stairs A down',0)]):
    result = pair(mates)
    assert result['holds'] and not result['links']
restricted = detect(rgb,grid,surface,[line('locked',105,105),line('stairs A down',105,105)])
assert 'locked' in restricted['stairs'][0]['restrictions']
assert not pair([up,restricted])['links']
json.dumps([joined,up,down],allow_nan=False)

rows = ['...#...','.......','...#...','.......','.......','...#...']
tiles = np.full((120,140,3),220,np.uint8)
tiles[:,60:80] = 0
tiles[20:40,60:80] = tiles[60:100,60:80] = [40,150,210]
g = dict(x=0,y=0,dx=20,dy=20,rows=6,cols=7)
s = dict(rows=rows,walls=[])
result = detect(tiles,g,s)
assert len(result['doors'])==6 and all(d['open'] for d in result['doors']),result
result = detect(tiles,g,s,[line('hidden',70,70)])
assert sum(d['open'] for d in result['doors'])==2
s['walls'] = [[[1,2],[1,3]]]
assert sum(d['open'] for d in detect(tiles,g,s)['doors'])==4
# A third symbol on a junction has only one wall flank. It needs repeated
# witnesses elsewhere on the page and distinct materials in the through lane.
tiles=np.full((140,140,3),210,np.uint8)
tiles[:,80:]=[141,100,90]
tiles[:,60:80]=0
tiles[100:120,60:80]=tiles[60:80,60:80]=tiles[20:40,60:80]=[0,120,245]
tiles[120:,60:80]=210
g['rows']=7
s=dict(rows=['...#...','.......']*3+['.......'],walls=[])
assert len(detect(tiles,g,s)['doors'])==6
closed=detect(tiles,g,s,[line('locked',70,110)])
assert sum(d['open'] for d in closed['doors'])==4
assert len([d for d in closed['doors'] if not d['open']])==3
tiles[100:120,60:80]=[45,240,90]
assert len(detect(tiles,g,s)['doors'])==4
print('passage controls passed')
