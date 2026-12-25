"""Generated regional controls, no benchmark images or annotations."""
from pathlib import Path
import json
import sys
import runpy
import subprocess
from tempfile import TemporaryDirectory

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.atlas63 import intake, regional, verification
from PIL import Image
import numpy as np


def fixture(sparse=False):
    fills=np.full((24,32,3),[21,20,27],np.uint8)
    boxes=[(1,1,11,15),(1,16,11,15),(12,1,11,15),(12,16,11,15)]
    if sparse:
        boxes=[(2,2,9,13),(2,18,9,12),(13,2,9,13),(13,18,9,12)]
    for r,c,h,w in boxes:
        fills[r:r+h,c:c+w]=[67,79,90]
        fills[r+1:r+h-1,c+1:c+w-1]=[238,235,224]
    fills[5:8,6:10]=[21,20,27]
    fills[14:21,21]=[67,79,90]
    return np.repeat(np.repeat(fills,18,axis=0),18,axis=1)


def audit(rgb, mask, walls=()):
    h,w=mask.shape
    grid=dict(x=0,y=0,dx=18,dy=18,cols=w,rows=h)
    pct=(mask*100).tolist()
    area=dict(rows=regional.rows(mask),walls=list(walls),uncertain=[],holds=[],
              evidence=dict(coveragePct=pct,centerPct=pct,conflictPct=(mask*0).tolist()))
    verification.audit(rgb,grid,dict(method='enclosure'),area)
    return area


def diffuse(gray, positives, negatives, rounds=60):
    # Fixed-seed four-neighbor harmonic relaxation. No labels without both
    # trusted classes. This experiment stays outside the production reader.
    if not positives.any() or not negatives.any():
        return positives
    labels=np.full(gray.shape,.5)
    labels[positives],labels[negatives]=1.,0.
    for _ in range(rounds):
        z=np.zeros_like(labels)
        mass=np.zeros_like(labels)
        for axis in (0,1):
            for d in (-1,1):
                w=np.exp(-np.square((gray-np.roll(gray,d,axis))/12))
                w.swapaxes(0,axis)[0 if d>0 else -1]=0
                z+=w*np.roll(labels,d,axis)
                mass+=w
        labels=np.where(positives|negatives,labels,z/np.maximum(mass,1e-12))
    return labels>.90


def ruled_controls():
    from campaign.mapmaking.atlas63 import outlines
    for pitch,reverse in [(20,False),(29,True)]:
        grid=dict(rows=16,cols=23,x=0,y=0,dx=pitch,dy=pitch)
        cells=np.full((16,23,3),[12,29,36],np.uint8)
        def raster():
            pixels=cells.repeat(pitch,0).repeat(pitch,1)
            pixels[::pitch]=pixels[:,::pitch]=[90,114,180]
            return 255-pixels if reverse else pixels
        assert outlines.ruled(raster(),grid) is None
        cells[2:14,3:20]=[241,239,210]
        assert outlines.ruled(raster(),grid) is None
        cells[3:13,4:19]=[94,73,42]
        cells[3:13,11]=[241,239,210]
        cells[[5,10],11]=[196,95,164]
        art=raster()
        proposal=outlines.ruled(art,grid)
        area=outlines.project(art,grid,proposal)
        verification.audit(art,grid,proposal,area)
        intake.thresholds.detect(art,grid,area)
        assert area['rows']==regional.rows((cells[:,:,0]==94)|(cells[:,:,0]==196))
        assert not area['walls']
    print('Ruled fills, reversed colors, wall, thresholds, blank and unfilled controls passed')


def stroke_controls():
    from campaign.mapmaking.atlas63 import outlines
    for pitch,palette in [(19,[[30,41,87],[57,126,136],[212,230,197],[140,40,123]]),
                          (27,[[249,244,189],[180,193,115],[66,34,25],[99,126,180]]),
                          (36,[[47,84,27],[200,202,158],[82,34,22],[80,87,93]])]:
        grid=dict(rows=15,cols=20,x=0,y=0,dx=pitch,dy=pitch)
        pixels=np.empty((15*pitch,20*pitch,3),np.uint8)
        paper,fill,wall,line=palette
        def ruled():
            a=pixels.copy()
            a[::pitch]=a[:,::pitch]=line
            return a
        pixels[:]=paper
        assert outlines.ruled(ruled(),grid) is None
        expected=np.zeros((15,20),bool)
        for r,c,h,w in [(2,2,6,7),(4,12,9,5)]:
            pixels[r*pitch:(r+h)*pitch,c*pitch:(c+w)*pitch]=fill
            expected[r:r+h,c:c+w]=True
        assert outlines.ruled(ruled(),grid) is None
        for r,c,h,w in [(2,2,6,7),(4,12,9,5)]:
            box=pixels[r*pitch:(r+h)*pitch,c*pitch:(c+w)*pitch]
            d=round(pitch*.15)
            box[:]=wall
            box[d:-d,d:-d]=fill
        art=ruled()
        proposal=outlines.ruled(art,grid)
        assert proposal and proposal['candidates'][0]['evidence']['ruled']['inset']
        area=outlines.project(art,grid,proposal)
        verification.audit(art,grid,proposal,area)
        intake.thresholds.detect(art,grid,area)
        assert area['rows']==regional.rows(expected) and not area['walls']
    print('Three inset palettes, blank grids, unbordered fills and two islands passed')


def test():
    stroke_controls()
    ruled_controls()
    rgb=fixture()
    sheet=intake.observe(dict(doc='control',page=1,lines=[]),Image.fromarray(rgb),'fixture')
    reg=sheet['surface']['evidence']['regions']
    print(sheet['outline']['method'],sheet['calibration']['grid'],reg['tileMode'],len(reg['recovered']))
    print(reg.get('digital'))
    assert reg['tileRows'] and reg['candidateRows']!=reg['auditedRows']
    assert reg['auditReasons']['unsupported paper pocket'] and reg['recovered']
    assert reg['verifiedRows']==sheet['surface']['rows']
    assert reg['verifiedRows'][3][3]=='.' and reg['verifiedRows'][6][7]=='#'
    assert reg['verifiedRows'][17][21]=='#'
    json.dumps(sheet,allow_nan=False)
    sparse=fixture(True)
    alt=intake.observe(dict(doc='control',page=1,lines=[]),Image.fromarray(sparse),'fixture')
    regions=alt['surface']['evidence']['regions']
    assert regions['method']=='palette' and regions['tileRows']
    assert (np.array(list(map(list,regions['verifiedRows'])))=='.').sum()==275
    print('sparse palette',len(regions['recovered']),'recovered')
    mask=np.zeros((12,14),bool)
    mask[3:9,3:11]=True
    paper=np.full((216,252,3),249,np.uint8)
    assert not any('.' in r for r in audit(paper,mask)['rows'])
    print('paper held',int(mask.sum()))
    # Genuine shell, courtyard and a one-cell sliver across a known cut.
    patch=paper.copy()
    patch[36:180,36:216]=63
    patch[54:162,54:198]=236
    patch[90:126,108:144]=249
    edges=[[[3,3],[3,4]],[[3,3],[4,3]]]
    result=audit(patch,mask,edges)
    assert result['rows'][3][3]=='#' and result['rows'][3][4]=='.'
    assert all(result['rows'][r][6:8]=='##' for r in [5,6])
    print('mixed',len(result['evidence']['regions']['recovered']),'recovered')
    assert len(reg['recovered'])==449
    # Deliberately indistinguishable trim around an uncertain center island.
    gray=np.full((12,14),249.)
    gray[mask]=236
    trusted=mask.copy()
    trusted[5:7,6:8]=False
    neither=np.zeros_like(mask)
    assert not diffuse(gray,neither,~mask).any()
    refined=diffuse(gray,trusted,~mask)
    assert (refined&~trusted).sum()==4
    print('controlled void false positives: unrefined 0, seeded 4, no seed 0')


def integration():
    tools=runpy.run_path(str(Path(__file__).with_name('geometry63r-sources.py')))
    with TemporaryDirectory() as tmp:
        home=Path(tmp)
        tools['authored'](tmp)
        uvtt=intake.read([home/'sample.uvtt'])
        assert uvtt['sheets'][0]['geometry']['kind']=='uvtt'
        assert not uvtt['permissions']
        pdf=intake.read([tools['drawing'](tmp)])
        assert pdf['sheets'][0]['geometry']['alternatives'][0]['kind']=='pdf'
        image=home/'control.png'
        Image.fromarray(fixture()).save(image)
        inspect(image,home/'baseline')
        base=home/'baseline'/'observations.json'
        inspect(image,home/'comparison',base,base)
        def output(name):
            return json.loads((home/'comparison'/(name+'.json')).read_text())['output']
        assert output('fresh')['walkable']==output('historical')['walkable']==output('multi-input')['walkable']
        assert len(output('fresh')['walkable'])==449
        print('full read UVTT, PDF, PNG and repeat comparison passed')


def inspect(source,out,*archives):
    import os
    os.umask(0o077)
    out.mkdir(mode=0o700)
    def run(mode):
        subprocess.run(['node',Path(__file__).with_suffix('.cjs'),mode,source,out,*archives],check=True)
    run('pin')
    result=intake.read([source])
    with (out/'observations.json').open('x') as stream:
        json.dump(result,stream,allow_nan=False,separators=(',',':'))
    run('inspect')


if __name__=='__main__':
    if len(sys.argv)==1:
        test()
        integration()
    elif len(sys.argv) in (3,5):
        inspect(*map(Path,sys.argv[1:]))
    else:
        raise SystemExit('SOURCE NEW_DIR [V2_OBSERVATIONS V1_OBSERVATIONS]')
