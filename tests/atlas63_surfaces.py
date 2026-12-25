"""Generated maps only. Exercise floor evidence and independent edge cuts."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.atlas63.surfaces import analyze
import numpy as np


def fixture(background, paper, ruling, full=False, noise=0):
    y,x = np.indices((180,220))
    image = np.full((180,220,3), background, np.int16)
    room = (x>=30)&(x<=190)&(y>=30)&(y<=150)
    image[room] = paper
    grid = ((x%20==10)|(y%20==10))
    image[grid & (room | full)] = ruling
    for pos in (30,190):
        image[30:151,pos-2:pos+3] = 12
    for pos in (30,150):
        image[pos-2:pos+3,30:191] = 12
    image[30:90,108:113] = 12
    image[108:113,130:170] = 12
    image[50:70,50:70] = 3  # Void
    image[113:128,73:88] = (72,42,24)  # Solid obstacle
    image[74:86,134:146] = (198,124,96)  # Rug
    image[78:81,54:65] = 25
    if noise:
        image += np.random.default_rng(73).integers(-noise,noise+1,image.shape)
    return image.clip(0,255).astype(np.uint8)


def check(image):
    result = analyze(image, dict(x=10,y=10,dx=20,dy=20,rows=8,cols=10))
    json.dumps(result, allow_nan=False)
    rows = ['##########','#........#','#.#......#','#........#',
            '#........#','#..#.....#','#........#','##########']
    assert result['rows'] == rows, result
    assert result['walls'] == [[[r,4],[r,5]] for r in (1,2,3)] + [
        [[4,c],[5,c]] for c in (6,7)], result
    assert not result['holds']


if __name__ == '__main__':
    check(fixture(25,248,166))
    check(fixture(246,246,25))
    check(fixture(246,246,138,True))
    check(fixture(45,193,98,True,10))
    blank = analyze(np.full((80,80,3),255,np.uint8), dict(x=0,y=0,dx=20,dy=20,rows=4,cols=4))
    assert blank['holds'] and len(blank['uncertain']) == 16 and not blank['walls']
    assert blank['rows'] == ['####']*4
    print('4 surface styles, 2 exclusions, rug, marking, 5 exact walls, open corridor and blank refusal passed')
    tiles = ['#########','#..###..#','#.......#','#..###..#','#########']
    for wall, floor in [((12,34,56),(230,177,80)), ((225,200,170),(34,77,120))]:
        art = np.array([[wall if c=='#' else floor for c in row] for row in tiles],np.uint8)
        art = art.repeat(17,0).repeat(19,1)
        result = analyze(art,dict(x=0,y=0,dx=19,dy=17,rows=5,cols=9))
        assert result['rows'] == tiles and not result['walls'], result
        assert result['evidence']['rimRGB'] == list(wall)
    print('Two contrasting tile palettes and one-cell corridor passed')
    art[17:68,19:57] = (200,49,80)
    art[34:51,57:114] = (65,166,120)
    art[17:34,76:95] = (210,0,70)  # Isolated contrasting mark
    result = analyze(art,dict(x=0,y=0,dx=19,dy=17,rows=5,cols=9))
    assert result['rows'] == tiles and not result['walls'], result
    assert [1,4] in result['uncertain']
    print('Distinct room and corridor fills pass, isolated mark excluded')
    enclosed = ['             ',' WWWWWWWWWWW ',' WaaaWWWbbbW ',' WaaaXXXbbbW ',
                ' WaaaWWWbbbW ',' WWWWWWWWWWW ','             ']
    palette = {' ':(245,239,232),'W':(56,52,65),'a':(167,184,221),
               'b':(124,199,114),'X':(214,159,124)}
    plan = np.array([[palette[c] for c in row] for row in enclosed],np.uint8)
    for accent in (0,4,6):
        if accent:
            plan[3,4] = palette["a"]
            plan[3,accent] = (220,22,34)
        result = analyze(plan.repeat(13,0).repeat(13,1),
                         dict(x=0,y=0,dx=13,dy=13,rows=7,cols=13))
        assert result['rows'] == [''.join('#' if c in ' W' else '.' for c in row)
                                  for row in enclosed], result
        assert result['evidence']['wallRGB'] == list(palette['W'])
        assert ([3,accent] in result['uncertain']) == bool(accent)
    print('Separate wall and exterior, two chambers, corridor and threshold accent passed')
    for wall,hall in [((68,64,60),(69,64,60)),((247,240,233),(228,239,235))]:
        close=dict(palette,W=wall,X=hall)
        img=np.array([[close[c] for c in row] for row in enclosed],np.uint8)
        result=analyze(img.repeat(14,0).repeat(14,1),
                       dict(x=0,y=0,dx=14,dy=14,rows=7,cols=13))
        assert result['rows']==[''.join('#' if c in ' W' else '.' for c in row)
                                for row in enclosed],result
    print('Near-identical discrete fills separated by enclosure and exact material identity')
