"""Read only authorized guide rasters. Keep all recognized words local and unapproved."""
import os
os.environ['OMP_THREAD_LIMIT']='1'
import ctypes as c
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile
from PIL import ImageOps
from atlas import g, L, require
from visual_review import raster, fingerprint, poppler

MODEL='7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2'
ENGINE='9f5535d0f3f48b991b1de5726e9e552df2a86d7e174ceb60f6d716b814c711f0'
LEPT='7cb2c9679340b8a1ad90340c0384a8cf951c61e56f4c48a550a299a46c218a09'
FOLDER=g.WORK/'optical-v1'
ENGINE_ROOT=Path('/run/host/usr')
def engine():
    lept=ENGINE_ROOT/'lib64/libleptonica.so.6.0.0'
    lib=ENGINE_ROOT/'lib64/libtesseract.so.5.5.5'
    data=ENGINE_ROOT/'share/tesseract/tessdata'
    require(g.digest(lept)==LEPT and g.digest(lib)==ENGINE and g.digest(data/'eng.traineddata')==MODEL)
    c.CDLL(str(lept),mode=c.RTLD_GLOBAL)
    api=c.CDLL(str(lib))
    p,i,s=c.c_void_p,c.c_int,c.c_char_p
    for fun,ret,args in [
        ('Create',p,[]),('Delete',None,[p]),('Init3',i,[p,s,s]),('SetVariable',i,[p,s,s]),
        ('SetImage',None,[p,s,i,i,i,i]),('SetPageSegMode',None,[p,i]),('SetSourceResolution',None,[p,i]),
        ('GetTsvText',p,[p,i]),('Clear',None,[p]),('ClearAdaptiveClassifier',None,[p])]:
        fn=getattr(api,'TessBaseAPI'+fun)
        fn.restype=ret
        fn.argtypes=args
    api.TessDeleteText.argtypes=[p]
    api.TessDeleteText.restype=None
    handle=api.TessBaseAPICreate()
    require(handle and api.TessBaseAPIInit3(handle,os.fsencode(data),b'eng')==0)
    require(api.TessBaseAPISetVariable(handle,b'debug_file',b'/dev/null'))
    return api,handle

def words(api,handle,image,scale,psm):
    require(image.mode=='L' and psm in (3,6,7,11,12,13))
    pixels=image.tobytes()
    w,h=image.size
    api.TessBaseAPIClearAdaptiveClassifier(handle)
    api.TessBaseAPISetPageSegMode(handle,psm)
    api.TessBaseAPISetImage(handle,pixels,w,h,1,w)
    api.TessBaseAPISetSourceResolution(handle,int(72*scale))
    dest=api.TessBaseAPIGetTsvText(handle,0)
    require(dest)
    try: lines=c.string_at(dest).decode('utf-8').splitlines()
    finally:
        api.TessDeleteText(dest)
        api.TessBaseAPIClear(handle)
    out=[]
    rejected=0
    for row in lines:
        f=row.split('\t',11)
        if f[0]!='5':continue
        require(len(f)==12)
        left,top,dx,dy=map(int,f[6:10])
        if not f[-1].strip():continue
        if not (0<=left<left+dx<=w and 0<=top<top+dy<=h):
            rejected+=1
            continue
        out.append([left,top,left+dx,top+dy,int(float(f[10])),f[11],*map(int,f[2:5])])
    return dict(pixels=fingerprint(image),size=[w,h],scale=scale,psm=psm,words=out,**(dict(discarded=rejected) if rejected else {}))

def seal(folder,filename,record):
    """Immutable, same-directory, no replacement, owner-only records."""
    g.src.ensure_private(folder,True)
    require(Path(filename).name==filename and filename.endswith('.json'))
    dest=folder/filename
    data=g.encode(record)
    if not dest.exists():
        with NamedTemporaryFile(dir=folder,delete=False) as f:
            try:
                f.write(data)
                f.flush()
                os.fsync(f.fileno())
                os.link(f.name,dest)
            finally:Path(f.name).unlink(missing_ok=True)
    g.src.ensure_private(dest)
    require(dest.read_bytes()==data)
    return sha256(data).hexdigest()

def shape(record,unit,row):
    require(record['version']==1 and record['purpose']=='comparison' and record['permissions']==[])
    require(record['engine']==ENGINE and record['language']==MODEL and record['decoder']==LEPT)
    require(record['source']==unit['pin'] and record['unit']==unit['id'])
    require(record['original']==row['raster']['pin'])
    specs=[(3,3)]+([] if unit['text'] else [(3,11),(4,11)])
    for frame,(scale,mode) in zip(record['layers'],specs,strict=True):
        require(frame['psm']==mode and frame['scale']==scale)
        width,height=frame['size']
        for x,y,r,b,conf,t,*ids in frame['words']:
            require(0<=x<r<=width and 0<=y<b<=height and 0<=conf<=100 and len(ids)==3 and t.strip())
    return record

def scan(task):
    path,unit,row=task
    dest=FOLDER/(unit['id']+'.json')
    if dest.exists():
        g.src.ensure_private(dest)
        return g.digest(dest),len(shape(g.read(dest),unit,row)['layers'][0]['words'])
    require(unit['status']=='review-only' and row['unit']==unit['id'] and unit['pdf']==row['pdf'])
    api,h=engine()
    try:
        with L.pdf.PdfDocument(path) as doc:
            page=doc[unit['pdf']-1]
            try:
                require(fingerprint(raster(page,.5))==row['raster']['pin'])
                main=raster(page,3)
                frames=[words(api,h,main,3,3)]
                if not unit['text']:
                    frames.append(words(api,h,ImageOps.autocontrast(main),3,11))
                    frames.append(words(api,h,poppler(path,unit['pdf'],4),4,11))
            finally:page.close()
    finally:api.TessBaseAPIDelete(h)
    rec=dict(version=1,unit=unit['id'],purpose='comparison',permissions=[],engine=ENGINE,language=MODEL,
             decoder=LEPT,source=unit['pin'],original=row['raster']['pin'],layers=frames)
    return seal(FOLDER,dest.name,shape(rec,unit,row)),len(frames[0]['words'])

def tasks():
    units,layout,path=L.inputs()
    g.src.ensure_private(g.WORK,True)
    FOLDER.mkdir(mode=0o700,exist_ok=True)
    g.src.ensure_private(FOLDER,True)
    return [(path,units[r['unit']],r) for r in sorted(layout['units'],key=lambda r:bool(units[r['unit']]['text']))]

INVENTORY='cc5f1ace7f4b7c54519f6d45d78cd9dc3defa48adf82904e230ca36d5e048c00'

def readings(units,layout):
    g.src.ensure_private(FOLDER,True)
    manifest=FOLDER/'inventory.json'
    g.src.ensure_private(manifest)
    require(g.digest(manifest)==INVENTORY)
    expected=g.read(manifest)['units']
    require(set(expected)==set(units)=={r['unit'] for r in layout['units']})
    data={}
    for row in layout['units']:
        k=row['unit']
        require(units[k]['status']=='review-only' and units[k]['approval']=='withheld')
        file=FOLDER/(k+'.json')
        g.src.ensure_private(file)
        require(g.digest(file)==expected[k])
        data[k]=shape(g.read(file),units[k],row)
    return data
