"""Minimal local integration controls. No study inputs, keys or fitted profiles."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.source63 import MODELS, extract, independent, match, semantic
from PIL import Image, ImageDraw, ImageFont, ImageOps


def tile(s):
    ink=Image.new('L',(200,72))
    ImageDraw.Draw(ink).text((0,0),s,fill=255,font=ImageFont.load_default(50))
    return ImageOps.invert(ink.crop(ink.getbbox()))


def check(path):
    # The real local image and language encoders receive competing text prompts.
    result=semantic.arbitrate(tile('7'), ['7','1'], MODELS)
    assert result['choice']=='7' and result['similarity']['7']>result['similarity']['1']
    assert semantic.arbitrate(tile('18'), ['13','18'], MODELS)['choice'] is None
    assert extract._broken_text([dict(text='2/=7?>')]*55)
    assert not extract._broken_text([dict(text='109')]*55)

    rows=[dict(box=[n*70,0,n*70+30,45],panel='p',quality=.8,
               votes=[dict(method=m,text=k,confidence=.95) for m in ('tesseract','paddle')],
               reading=k,basis='consensus') for n,k in enumerate(('7','5'))]
    rows.append(dict(box=[140,0,200,45],panel='p',votes=[],quality=.8))
    both=Image.new('L',(tile('7').width+4+tile('5').width,max(tile('7').height,tile('5').height)),255)
    both.paste(tile('7'))
    both.paste(tile('5'),(tile('7').width+4,0))
    independent._templates(rows,[tile('7'),tile('5'),both])
    assert rows[-1]['reading']=='75'
    assert [d['source'] for d in rows[-1]['templates']]==[r['box'] for r in rows[:2]]

    Image.new('RGB',(400,200),'white').save(path)
    p=dict(image=path, panels=[dict(id='a',kind='map',box=[0,0,400,200])],
           labels=[dict(text='3',method='native',panel='a',box=[8,10,30,40])],
           captions=[], legends=[], layout=[], images=[[0,0,400,200]], diagnostics=[],
           lines=[dict(text='A long row of table text',box=[1,y,390,y+20]) for y in (1,26,51)])
    with patch.object(semantic,'embed',return_value=(None,[.1,.1,.3,.2])):
        semantic.review(p,MODELS)
    assert not p['panels'] and not p['labels'] and all(l['role']=='table' for l in p['lines'])
    doc=dict(doc='t',page=1,lines=[dict(text=s,box=[0,i*16,220,i*16+14],role='heading')
              for i,s in enumerate(['2–5. Rooms','2. Tower. Wet floor.','3. Hall. Dry steps.'])])
    assert [s['key'] for s in match._sections([doc],set())]==['2','3']
    print('PASS disputed digits, abstention, same-page templates, table exclusion, encoding and range controls')


if __name__=='__main__':
    with TemporaryDirectory() as tmp:
        check(Path(tmp)/'control.png')
