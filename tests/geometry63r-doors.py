"""Synthetic, answer-file-free crossing controls. Run with the project Python runtime."""
from pathlib import Path
import json
import subprocess
import sys

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.atlas63 import intake, passages, thresholds, verification
from PIL import Image
import numpy as np


def probe(image, rows, lines=(), geometry=None, uncertain=()):
    g = dict(rows=len(rows),cols=len(rows[0]),x=0,y=0,dx=40,dy=40)
    area = dict(rows=rows,walls=[],uncertain=list(uncertain),evidence={})
    assert not passages.detect(image,g,area)['doors']
    result = thresholds.detect(image,g,area,lines,geometry)
    verification.edges(area,result)
    json.dumps([area,result],allow_nan=False)
    return area,result


def marker(text,x=140,y=60):
    return dict(text=text,box=[x-5,y-4,x+5,y+4])


def controls():
    rows = ['...#...']*7
    tiles = np.full((280,280,3),210,np.uint8)
    tiles[:,120:160] = 20
    tiles[40:80,120:160] = tiles[160:240,120:160] = [40,150,210]
    for flip in (False,True):
        image = tiles.transpose(1,0,2) if flip else tiles
        layout = [''.join(row) for row in zip(*rows)] if flip else rows
        area,result = probe(image,layout)
        assert len(area['evidence']['thresholds']['recovered'])==3
        assert len(result['doors'])==6 and all(d['verifiedOpening'] for d in result['doors'])
    for label in ('locked','hidden','one-way','blocked','S','←'):
        _,result = probe(tiles,rows,[marker(label)])
        assert sum(d['open'] for d in result['doors'])==4
        assert all(d['restrictions'] for d in result['doors'] if not d['open'])
    for geometry in [dict(walls=[[[3,1],[3,2]]]),
                     dict(portals=[dict(bounds=[[4,1],[4,2]],closed=True)])]:
        area,result = probe(tiles,rows,geometry=geometry)
        assert sum(d['verifiedOpening'] for d in result['doors'])==4 and area['walls']
    for options in [dict(geometry=dict(conflicts=['transform'])),dict(uncertain=[[1,2]])]:
        area,result = probe(tiles,rows,**options)
        assert area['rows'][1][3]=='#'
    single = tiles.copy()
    single[160:240,120:160] = 20
    area,result = probe(single,rows)
    assert not result['doors']
    assert area['evidence']['thresholds']['candidates'][0]['holds']==['insufficient repetition']
    solid = tiles.copy()
    solid[:,118:123]=0
    assert not probe(solid,rows)[1]['doors']
    solid[:,120:160]=20
    assert not probe(solid,rows)[1]['doors']

    frame = np.full((200,200,3),255,np.uint8)
    frame[:,80:120]=0
    frame[80:120,80:120]=255
    frame[80:120,78:83]=0
    frame[85:115,74:87]=0
    frame[88:112,76:85]=255
    for flip in (False,True):
        image = frame.transpose(1,0,2) if flip else frame
        layout = ['.....','.....','#####','.....','.....'] if flip else ['..#..']*5
        area,result = probe(image,layout)
        assert area['rows'][2][2]=='.' and sum(d['open'] for d in result['doors'])==2
    def stair(text):
        return passages.detect(tiles,dict(rows=7,cols=7,x=0,y=0,dx=40,dy=40),
                               dict(rows=rows,walls=[]),[marker(text,60,60)])
    up,down = stair('stairs A up 10 ft'),stair('stairs A down')
    assert len(passages.pair([up,down])['links'])==1
    assert not passages.pair([up,down,down])['links']
    assert not passages.pair([stair('locked stairs A up'),down])['links']
    print('3.1–3.2 repeated accents, rotated frames, cuts, restrictions and ambiguous stairs passed')


def dungeon(lines=()):
    art = np.full((24,32,3),[21,20,27],np.uint8)
    art[1:23,1:31]=[67,79,90]
    for left,right in ((2,10),(11,19),(20,26),(27,30)):
        art[2:22,left:right]=[238,235,224]
    art[5,10] = art[14,19] = [202,110,34]
    page = dict(doc='synthetic',page=1,lines=lines)
    image = Image.fromarray(art.repeat(18,0).repeat(18,1))
    return intake.observe(page,image,'fixture')


def graph():
    reports=[]
    for label in ('','hidden','locked','one-way'):
        sheet=dungeon([marker(label,189,99)] if label else [])
        assert sheet['surface']['evidence']['thresholds']['recovered']==[[5,10],[14,19]]
        report=intake.propose([sheet])
        assert report['authority']=='authoring-only' and not report['permissions']
        assert len(report['inspectionDoors'])==(2 if label else 4)
        reports.append(report)
    subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],
                   input=json.dumps(reports,allow_nan=False),text=True,check=True)


if __name__=='__main__':
    controls()
    graph()
