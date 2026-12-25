"""Audit newly measured words and exact-code render comparisons. Counts only."""
from collections import Counter
from copy import deepcopy
from pathlib import Path
from hashlib import sha256
from io import BytesIO
import re
import sys
import traceback
from PIL import Image,ImageOps
from pypdf import PdfReader
from pypdf.generic import ContentStream
HERE=Path(__file__).resolve()
sys.path[:0]=[str(HERE.parents[2]/'campaign/production-source'),str(HERE.parents[2])]
import connection_image as c
import connection_image_glyphs as gc
from atlas_lexicon import lexicon,norm
from atlas_ocr import readings,FOLDER
from visual_review import fingerprint,poppler

COUNT=Counter()


def pinned(name,expected):
    c.g.src.ensure_private(FOLDER,True)
    c.g.src.ensure_private(FOLDER/name)
    assert c.g.digest(FOLDER/name)==expected
    data=c.g.read(FOLDER/name)
    assert data['authority']=='citation-only' and not data['permissions']
    return data


def intersection(x,y):
    return max(0,min(x[2],y[2])-max(x[0],y[0]))*max(0,min(x[3],y[3])-max(x[1],y[1]))


def ratio(x,y):
    part=intersection(x,y)
    size=lambda r:(r[2]-r[0])*(r[3]-r[1])
    return 1000*part//(size(x)+size(y)-part)


def verify_images(units,layout,path):
    native=pinned(c.NAME,c.NATIVE)
    local=pinned('connection-image-local.json',c.LOCAL)
    assert local['inputs']==[c.NATIVE,c.INVENTORY]
    assert native['revision']==local['revision']==layout['revision']
    assert native['pages'].keys()==local['pages'].keys()=={k for k,u in units.items() if not u['text']}
    scans=readings(units,layout)
    lex=lexicon(units,layout)
    book=PdfReader(path)
    for k,page in native['pages'].items():
        assert units[k]['approval']=='withheld' and not page['transcribed']
        idx=units[k]['pdf']
        obj=book.pages[idx-1]
        operations=ContentStream(obj.get_contents(),book).operations
        assert [op for _,op in operations]==[b'q',b'cm',b'Do',b'Q']*2
        paint=obj['/Resources']['/XObject'][operations[-2][0][0]].get_object()
        assert paint['/Subtype']=='/Image' and not paint.get('/Mask') and not paint.get('/SMask')
        raw=paint.get_data()
        assert sha256(raw).hexdigest()==page['record']['layer']
        im=Image.open(BytesIO(raw))
        assert list(im.size)==page['record']['size']
        native_image=im.crop(page['record']['crop']).convert('L')
        assert fingerprint(native_image)==page['raw']
        assert fingerprint(ImageOps.autocontrast(native_image))==page['layer']['pixels']
        words=page['layer']['words']
        COUNT['words']+=len(words)
        assert not page['layer'].get('discarded',0)
        a,_,_,d,tx,ty=map(float,operations[-3][0])
        def projected(rect,scale,media):
            bounds=obj.mediabox if media else obj.cropbox
            x0,y0=page['record']['crop'][:2]
            x=lambda v:round((tx+(v+x0)*a/im.width-float(bounds.left))*scale)
            y=lambda v:round((float(bounds.top)-ty-d+(v+y0)*d/im.height)*scale)
            return [x(rect[0]),y(rect[1]),x(rect[2]),y(rect[3])]
        seen=set()
        for pair in page['pairs']:
            word=words[pair['index']]
            assert word[4]>=60 and pair['pin']==c.pin(norm(word[5]))
            for layer,n in pair['matches']:
                assert (layer,n) not in seen
                seen.add((layer,n))
                frame=scans[k]['layers'][layer]
                sample=frame['words'][n]
                assert norm(sample[5])==norm(word[5]) and sample[4]>=60
                assert ratio(projected(word,frame['scale'],layer==2),sample)>=500
            COUNT['paired']+=1
        trials=local['pages'][k]
        assert [v['index'] for v in trials]==[i for i,w in enumerate(words) if w[4]>=60 and len(norm(w[5]))>=2]
        if not trials:
            continue
        frame=poppler(path,idx,4)
        assert fingerprint(frame)==scans[k]['layers'][2]['pixels']
        ok=False
        for attempt in trials:
            word=words[attempt['index']]
            token=norm(word[5])
            x,y,r,b=attempt['clip']
            assert 0<=x<r<=frame.width and 0<=y<b<=frame.height
            detail=attempt['reading']
            assert detail['pixels']==fingerprint(frame.crop([x,y,r,b]))
            box=projected(word,4,True)
            assert [v-(y if i%2 else x) for i,v in enumerate(box)]==attempt['rect']
            conflict=False
            for i,whole in enumerate(scans[k]['layers']):
                bounds=projected(word,whole['scale'],i==2)
                for w in whole['words']:
                    if w[4]>=60 and norm(w[5]) and ratio(w,bounds)>=500 and norm(w[5])!=token:
                        conflict=True
            candidates=[i for i,v in enumerate(detail['words']) if norm(v[5]) and ratio(v,attempt['rect'])>=300]
            independent=False
            if len(candidates)==1 and not conflict:
                hit=detail['words'][candidates[0]]
                independent=(token.isalpha() and len(token)>=3 and token==norm(hit[5])
                             and min(word[4],hit[4])>=70 and ratio(hit,attempt['rect'])>=600)
            assert independent==(attempt['state']=='supported')
            assert conflict==attempt['conflict']
            COUNT['trials']+=1
            if not independent:
                COUNT['held']+=1
                continue
            ok=True
            COUNT['supported']+=1
            # Exclude any overlap with a previously located observation.
            # A different OCR word number alone does not make a new position.
            hits=[v for v,_ in lex[k]['pairs'] if intersection(scans[k]['layers'][2]['words'][v],box)]
            if not hits:
                COUNT['distinct']+=1
            for edit in ('duplicate','low','wrong','shift'):
                fake=deepcopy(detail)
                rec=fake['words'][candidates[0]]
                if edit=='duplicate': fake['words'].append(deepcopy(rec))
                elif edit=='low':rec[4]=59
                elif edit=='wrong':rec[5]='altered'+rec[5]
                else:rec[:4]=[0,0,1,1]
                assert c.agreement(fake,token,attempt['rect']) is None
                COUNT['refused']+=1
        if ok:COUNT['sheets']+=1
        frame.close()


def verify_glyphs(units,layout,path):
    controls=pinned(gc.NAME,gc.GLYPHS)
    assert controls['revision']==layout['revision'] and controls['inputs']==[c.VISUAL,gc.PRECISION]
    old=c.trusted('visual-review',c.VISUAL)
    assert set(controls['evidence'])=={s['unit'] for s in old['glyphs']}
    source=PdfReader(path)
    for k,entry in controls['evidence'].items():
        u=units[k]
        assert entry['authority']=='withheld' and u['approval']=='withheld'
        r=entry['record']
        n=u['pdf']-1
        reference=source.pages[n]
        terms=gc.operations(source,reference)
        _,font,parts=next(v for v in terms if v[0]==r['position'])
        raw=font['/ToUnicode'].get_data()
        assert sha256(raw).hexdigest()==r['cmap']
        a,b=r['span']
        character=c.L.clean(u['text'][a:b])[0]
        assert len(character)==1 and c.pin(u['text'][a:b])==r['proof']
        pairs=re.findall(rb'<([A-Fa-f0-9]{4})>\s*<([A-Fa-f0-9]+)>',raw.split(b'beginbfchar')[1].split(b'endbfchar')[0])
        roots=[(bytes.fromhex(x.decode()),bytes.fromhex(y.decode()).decode('utf-16be')) for x,y in pairs]
        code,value=next((x,y) for x,y in roots if sha256(x).hexdigest()==r['encoded'])
        assert c.L.clean(value)[0]==character and c.pin(value)==r['decoded']
        assert r['expanded']==(len(value)>1)
        raw_chars=[bytes(v) if type(v) is not str and isinstance(v,bytes) else v.original_bytes
                   for v in parts if isinstance(v,(bytes,str))]
        assert sum(block[i:i+2]==code for block in raw_chars for i in range(0,len(block),2))==1
        # Controls must have the same page stream except for a single ink
        # mode change around the exact, independently identified code.
        command=dict(r,code=code)
        sequences=[]
        for silent in (False,True):
            test=PdfReader(BytesIO(gc.control(source,n,command,silent)))
            seq=ContentStream(test.pages[0].get_contents(),test).operations
            modes=[i for i,(_,kind) in enumerate(seq) if kind==b'Tr']
            j,stop=modes
            assert stop==j+2 and seq[j][0][0]==(3 if silent else 0) and seq[stop][0][0]==0
            assert seq[j+1][1]==b'Tj'
            token=seq[j+1][0][0]
            assert (token.original_bytes if isinstance(token,str) else bytes(token))==code
            sequences.append(seq[:j]+seq[j+1:])
        assert sequences[0]==sequences[1]
        assert len(entry['renderings'])==2
        changes=[v['changed'] for v in entry['renderings']]
        assert all((v['changed']==0)==(v['baseline']==v['counterfactual']) for v in entry['renderings'])
        if r['objectEmpty']:
            assert not any(changes)
            COUNT['empty']+=1
        else:
            assert r['expanded'] and all(v['overlap']>0 for v in entry['renderings'])
            COUNT['multi']+=1


if __name__=='__main__':
    try:
        assert sys.argv[1:] in ([],['--rebuild'])
        if sys.argv[1:]:
            assert c.seal(FOLDER,c.NAME,c.compile_native())==c.NATIVE
            assert c.seal(FOLDER,'connection-image-local.json',c.local_evidence())==c.LOCAL
            assert gc.seal(FOLDER,gc.NAME,gc.inspect())==gc.GLYPHS
        units,layout,path=c.L.inputs()
        verify_images(units,layout,path)
        verify_glyphs(units,layout,path)
        assert COUNT['trials']==61 and COUNT['held']+COUNT['supported']==61
        assert COUNT['empty']==COUNT['multi']==1
        print('PASS 9 image-only sheets. The final visible native JPEGs produced',COUNT['words'],'detections,',
              COUNT['paired'],'matched a prior rendered word. Rechecked',COUNT['trials'],'eligible words on separate local crops.')
        print('PASS',COUNT['supported'],'supported crop comparisons on',COUNT['sheets'],'sheets,',COUNT['distinct'],
              'fully disjoint from every prior paired position.',COUNT['held'],'crop holds and',COUNT['refused'],'rejected altered controls.')
        print('PASS Both PDF codes independently located. The exact visibility control reproduced the source in both engines. One empty object painted no pixels. One multi-character mapping changed pixels in both crops.')
        print('LIMIT Neither character has an unambiguous replacement. All nine transcripts, both disputes, placements, disclosures and play permissions remain withheld.')
    except Exception as exc:
        print('STOP',type(exc).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(exc.__traceback__) if 'connection_image' in x.filename])
        raise SystemExit(1)
