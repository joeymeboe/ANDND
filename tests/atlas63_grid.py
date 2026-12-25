"""Generated controls for atlas grid observation. No map files."""
import json
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.atlas63.grid import calibrate
import numpy as np


def paper():
    return np.full((390, 510, 3), [212, 180, 154], dtype=np.uint8)


def sample(dx, dy, faint=False, margin=0):
    image = paper()
    for plane, start, pitch in ((image, 11, dx), (image.transpose(1, 0, 2), 9, dy)):
        for i, pos in enumerate(np.arange(start, plane.shape[1]-margin-1, pitch)):
            if pos >= margin:
                plane[margin:len(plane)-margin, round(pos)] = (
                    [208, 176, 151] if faint else [10, 20, 15] if i % 2 else [155, 125, 80])
    if faint:
        noise = np.random.default_rng(1729).normal(0, 4, image.shape)
        image = np.clip(image + noise, 0, 255).astype(np.uint8)
    return image


def check():
    legend = [dict(text='Level 2 · Elevation −10 ft · 1 square = 5 feet · N →', box=[1, 2, 3, 4])]
    for dx, dy, faint, margin in [(28, 32, False, 0), (22.5, 22.5, True, 70),
                                  (36, 36, False, 90), (16, 16, True, 0)]:
        result = calibrate(sample(dx, dy, faint, margin), legend)
        json.dumps(result, allow_nan=False)
        assert not result['holds'], result
        assert (result['rotation'], result['height'], result['elevationFeet'], result['feet']) == (270, 2, -10, 5)
        g = result['grid']
        for axis, origin, pitch, count, size in [('x', 11, dx, 'cols', 510), ('y', 9, dy, 'rows', 390)]:
            assert g[count] == int((size+2-origin)//pitch), result
            for i in range(g[count]+1):
                assert abs(g[axis]+g['d'+axis]*i - (origin+pitch*i)) < 1, result
    r, c = np.indices(paper().shape[:2])
    colors = np.random.default_rng(12).integers(70, 215, (18, 24, 3), dtype=np.uint8)
    tiles = colors[(r+15)//24, (c+13)//24]
    tiled = calibrate(tiles)
    assert tiled['grid'] == dict(x=11, y=9, dx=24, dy=24, cols=20, rows=15), tiled
    assert tiled['evidence']['x']['source'] == 'boundaries'
    for pitch in (6, 7, 8, 15):
        sparse = np.zeros((24*pitch, 45*pitch, 3), dtype=np.uint8)
        for j in (1, 10, 19, 28, 37):
            for i in range(1, 22, 3):
                sparse[i*pitch:(i+2)*pitch, j*pitch:(j+1)*pitch] = 175
        fitted = calibrate(sparse)
        assert fitted['grid'] == dict(x=0, y=0, dx=pitch, dy=pitch, cols=45, rows=24), fitted
        # No hard-coded palette, scale, footer location or caption height.
        rng=np.random.default_rng(pitch)
        decorated=sparse.copy()
        decorated[rng.integers(len(sparse),size=7),rng.integers(sparse.shape[1],size=7)]=253
        for axis in (0,1):
            size=list(decorated.shape)
            size[axis]=2*pitch+3
            band=rng.integers(1,255,size=size,dtype=np.uint8)
            for leading in (False,True):
                art=np.concatenate([band,decorated] if leading else [decorated,band],axis=axis)
                found=calibrate(art)
                x,y=(size[axis] if a==axis and leading else 0 for a in (1,0))
                assert found['grid']==dict(x=x,y=y,dx=pitch,dy=pitch,cols=45,rows=24),found
                assert any('excluded' in hold for hold in found['holds'])
    bands = paper()
    bands[(r % 10 < 5) | (c % 10 < 5)] = 30
    assert calibrate(bands)['grid'] is None
    stripes = paper()
    stripes[:, ::18] = 0
    for image in (paper(), stripes, np.random.default_rng(5).integers(256, size=paper().shape, dtype=np.uint8)):
        result = calibrate(image)
        assert result['grid'] is None and result['rotation'] is None, result
    conflict = calibrate(sample(30, 30), legend + [dict(text='north up, 10 ft per square')])
    assert conflict['rotation'] is conflict['feet'] is None
    print('4 ruled, 5 tiled, 16 marginal-band controls, 4 refusals and conflicting legend passed')


if __name__ == '__main__':
    check()
