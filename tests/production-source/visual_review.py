"""Offline independent transform and raster audit. Emit aggregate numbers only."""
from copy import deepcopy
from hashlib import sha256
from math import ceil, floor
from pathlib import Path
import sys

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path[:0]=[str(ROOT/'campaign/production-source'),str(ROOT)]
import visual_review as V
from PIL import Image
import numpy as np


def require(ok):
    if not ok:
        raise ValueError('Evidence rejected')


def transforms():
    class Sheet:
        def get_rotation(self):return 0
        def get_bbox(self):return 2.4,1.6,101.9,201.1
        def get_mediabox(self):return 0.,0.,105.,204.
        def get_height(self):return 199.5
    sheet=Sheet()
    b=[8,10,14,16]
    require(V.corrected_box(sheet,b,1.5)==[8,17,18,27])
    require(V.corrected_box(sheet,b,1.5,media=True)==[12,21,21,31])
    require(V.corrected_box(sheet,b,1.5,plumber=True)==[8,10,18,20])
    require(V.corrected_box(sheet,b,1.5,plumber=True,media=True)==[12,15,21,24])
    require(V.corrected_box(sheet,[0,0,10,10],2,size=(14,16))==[0,3,14,16])
    for box,scale in (([1,2,1,2],1),([7,10,14,16],float('nan')),([109,11,120,30],1),([1,2,3,4],0)):
        deny(lambda:V.corrected_box(sheet,box,scale))
    sheet.get_rotation=lambda:90
    deny(lambda:V.corrected_box(sheet,b))


def deny(fn):
    try:
        fn()
    except (ValueError,KeyError,TypeError):
        totals['negativeControls']+=1
        return
    raise AssertionError('rejection missing')


def validate(record,baseline):
    units,layout,path,atlas,notes,register=baseline
    expected={u['id'] for u in units.values() if not u['text']}
    require(record['authority']=='review-only' and record['inputs']==V.INPUT_SET and
            record['revision']==layout['revision'] and record['format']==1)
    require(len(record['images'])==len(expected)==9 and set(r['unit'] for r in record['images'])==expected)
    for item in record['images']:
        k=item['unit']
        require(k in units and item['approved'] is False and item['transcribed'] is False)
        require(item['prior']==V.pin(notes[k]['observation'])==atlas[k]['prior'])
        require(item['source']==atlas[k]['render']['raster'] and item['second']==atlas[k]['render']['independent'])
        require([e['index'] for e in item['registration']]==units[k]['figures'])
        require(len(item['images'])==2 and all(len(x['pin'])==64 and min(x['dimensions'])>0 for x in item['images']))
        for fig in item['registration']:
            reg=register['illustrations'][fig['index']]
            require(fig['transcribed'] is False and V.pin(reg['contents_reference'])==fig['titlePin'])
            require(int(reg['pdf_start'])==units[k]['pdf'])
            literal=reg['contents_reference'].lower() in notes[k]['observation'].lower()
            require(fig['label']==('literal' if literal else 'parts-only'))
    disputed={u['unit']:u['glyphReview'] for u in layout['units'] if 'glyphReview' in u}
    require(len(record['glyphs'])==2 and set(r['unit'] for r in record['glyphs'])==set(disputed))
    for glyph in record['glyphs']:
        data=disputed[glyph['unit']]
        require(glyph['state']=='withheld' and glyph['approval'] is False)
        proof=glyph['observation']
        require(glyph['crop']==data['visual'] and proof['original']==data['box'])
        require(not proof['supported'] and len(proof['measurements'])==3)
        require(all(t['ink']==0 and t['range'][0]>=128 for t in proof['measurements']))
    row,=record['markers']
    require(row['interpretation'] is False and row['state']=='located' and row['previous']=='withheld')
    old,=[r for r in atlas[row['unit']]['marker'] if r['state']=='withheld']
    require(row['offset']==old['offset'] and row['end']==old['end'])
    require([f['original'] for f in row['lines']]==[x['box'] for x in old['lines']])
    require(any(min(t['checks'])<10 for t in old['lines']))
    for line in row['lines']:
        measurements=line['measurements']
        require(line['supported'] and len(measurements)==3)
        require([(q['media'],q['scale']) for q in measurements]==[(False,4),(True,4),(False,8)])
        require(min(t['perThousand'] for t in measurements)>100 and
                all(t['ink']>0 and t['range'][0]<100<t['range'][1] for t in measurements))


def independently(record,base):
    units,_,path,*_=base
    from pypdf import PdfReader
    source=PdfReader(path)
    spots=record['glyphs']+record['markers']
    with V.L.pdf.PdfDocument(path) as pdf:
        for item in spots:
            n=units[item['unit']]['pdf']
            page=pdf[n-1]
            try:
                source_page=source.pages[n-1]
                crop=source_page.cropbox
                media=source_page.mediabox
                for is_media,scale in [(False,4),(True,4),(False,8)]:
                    im=V.poppler(path,n,scale) if is_media else V.raster(page,scale)
                    frame=media if is_media else crop
                    for row in ([item['observation']] if 'observation' in item else item['lines']):
                        mark,=[x for x in row['measurements'] if x['scale']==scale and x['media']==is_media]
                        raw_box=row['original']
                        ref_height=float(media.top if 'observation'in item else crop.height)
                        dx=float(media.left if 'observation'in item else 0)-float(frame.left)
                        dy=float(frame.top)-ref_height
                        expected=[(floor if i<2 else ceil)(scale*(x+(dx if i%2==0 else dy))) for i,x in enumerate(raw_box)]
                        require(all(abs(x-y)<=1 for x,y in zip(expected,mark['box'])))
                        x,y,r,b=mark['box']
                        require(0<=x<r<=im.width and 0<=y<b<=im.height)
                        a=np.asarray(im)[y:b,x:r]
                        require(mark['ink']==int((a<128).sum()) and mark['range']==[int(a.min()),int(a.max())])
                        require(sha256(a.tobytes()).hexdigest()==mark['pin'])
                        totals['geometryComparisons']+=1
                    im.close()
            finally:
                page.close()


def run():
    transforms()
    data=V.inspect()
    base=V.load()
    validate(data,base)
    independently(data,base)
    for i in range(12):
        bad=deepcopy(data)
        if i==0:bad['images'].pop()
        elif i==1:bad['images'][0]['approved']=True
        elif i==2:bad['images'][0]['transcribed']=True
        elif i==3:bad['images'][0]['prior']='changed'
        elif i==4:next(x for x in bad['images'] if x['registration'])['registration'].pop()
        elif i==5:bad['glyphs'][0]['state']='accepted'
        elif i==6:bad['glyphs'][0]['observation']['measurements'][0]['ink']=10
        elif i==7:bad['markers'][0]['interpretation']=True
        elif i==8:bad['markers'][0]['lines'][1]['measurements'].pop()
        elif i==9:bad['markers'][0]['lines'][1]['measurements'][0]['perThousand']=0
        elif i==10:bad['revision']='changed'
        else:bad['authority']='active'
        deny(lambda:validate(bad,base))
    V.publish(data)
    figures=[f for r in data['images'] for f in r['registration']]
    totals.update(imageOnly=len(data['images']),rasterObjects=sum(len(x['images']) for x in data['images']),
                  registeredFigures=len(figures),literalTitleMatches=sum(x['label']=='literal' for x in figures),
                  unregisteredImages=sum(not x['registration'] for x in data['images']),
                  transcriptions=0,heldGlyphs=len(data['glyphs']),markerLocated=len(data['markers']),
                  markerLines=sum(len(x['lines']) for x in data['markers']),approvals=0,readReserved=0)
    require(all(type(v) is int and v>=0 for v in totals.values()))
    import json
    print(json.dumps(totals,sort_keys=True))


if __name__=='__main__':
    totals=dict(geometryComparisons=0,negativeControls=0)
    try:
        run()
    except Exception as exc:
        tb=exc.__traceback__
        while tb.tb_next:
            tb=tb.tb_next
        raise SystemExit('Visual comparison refused at line '+str(tb.tb_lineno)) from None
