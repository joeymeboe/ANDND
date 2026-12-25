"""Independent review of the current scene owner's annotated locations.

Re-open the authorized original by page, not cached photographs. Keep source
citation, exact printed-label corroboration and physical placement separate.
"""
import re
from collections import defaultdict
from hashlib import sha256
from PIL import ImageOps
import connection_scene as scene
from atlas import L,get,g,require,pin
from atlas_scope import source_index,SCOPE
from atlas_review3 import stored,REVIEW
from atlas_lexicon import lexicon,locate,LEXICON
from atlas_rulebook import bound
from atlas_ocr import engine,words,MODEL,ENGINE,LEPT,FOLDER,seal
from visual_review import raster,fingerprint

INDEX='b6af9283eaeef95c968ba1a6ec952df8eb043e4ca2b5dbacb9ce5220cd8bdf0d'
PANEL='6f4e2a60afb107aadc09f3c93e639299ff89eede8b37dcb4911524fdbc43a35f'
def inputs():
    h=scene.read('handoff.json',INDEX)
    src=source_index()
    require(h['pins']['scope']==SCOPE and h['pins']['plates']==PANEL)
    models=scene.read('models.json',h['pins']['models'])
    panels=scene.read('panels.json',PANEL)
    require(h['revision']==src['revision']==panels['revision'] and not src['permissions'])
    require(len(models['models'])==len(h['attachments'])==16)
    require(set(h['aliases'])==set(panels['references'])==src['approved'].keys()|src['holds'].keys())
    require(set(h['aliases'].values())==h['owners'].keys())
    return h,panels,src

def location(panel,entry):
    frame=panel['frames'][entry['frame']]
    x,y=entry['pixel'];left,top,right,bottom=frame['crop']
    require(left<=x<right and top<=y<bottom)
    require([round(x-left,6),round(y-top,6)]==entry['local'])
    require(frame['kind']!='context' and not frame['permissions'])
    return frame['plate'],(x,y)

def probes(api,handle,image,at):
    # Unconstrained dictionary, full emitted tokens, no prompt or key-specific
    # whitelist. Locate the annotation inside the actual recognized glyph box.
    x,y=(round(4*n) for n in at)
    out=[]
    for w,h,psm in [(33,19,7),(45,26,13)]:
        required=(x-w,y-h,x+w+1,y+h+1)
        if any(n<0 for n in required[:2]) or required[2]>image.width or required[3]>image.height:continue
        a=ImageOps.autocontrast(image.crop(required))
        for view in [a,ImageOps.invert(a)]:
            layer=words(api,handle,view,4,psm)
            focused=[item for item in layer['words'] if item[0]<=w<item[2] and item[1]<=h<item[3]]
            if len(focused)!=1:continue
            t,=focused
            if t[4]<60 or not re.fullmatch(r'[a-zA-Z]+[0-9]+[a-zA-Z]?',t[5]):continue
            out.append(dict(code=pin(t[5].casefold()),confidence=t[4],shape=t[:4],crop=list(required),
                            image=layer['pixels'],mode=psm))
    return out

def read_patches():
    h,p,src=inputs()
    units,layout,path=L.inputs()
    require(layout['revision']==h['revision'])
    groups=defaultdict(list)
    found={};optical={}
    for tag,r in p['references'].items():
        for entry in r['observations']:
            f,point=location(p,entry)
            groups[f].append((tag,entry,point))
    require(groups.keys()=={f['plate'] for f in p['frames'].values() if f['keys']}<=p['images'].keys())
    api,handle=engine()
    try:
        with L.pdf.PdfDocument(path) as doc:
            for f,info in p['images'].items():
                plate=src['plates'][f];unit=units[plate['unit']]
                require(plate['role']=='survey' and info['source']==unit['pin']==plate['source']
                        and info['raster']==plate['raster'] and info['unit']==unit['id'])
                page=doc[unit['pdf']-1]
                try:
                    bitmap=page.render(scale=1)
                    try:im=bitmap.to_pil().copy()
                    finally:bitmap.close()
                    require(sha256(im.tobytes()).hexdigest()==info['page'] and list(im.size)==info['size'])
                    hires=None
                    for tag,mark,point in groups[f]:
                        x,y=map(round,point)
                        patch=im.crop((x-5,y-5,x+6,y+6))
                        require(fingerprint(patch)==mark['patch'])
                        lo,hi=patch.convert('L').getextrema()
                        require(hi-lo>19)
                        key=g.checksum([tag,mark])
                        require(key not in found)
                        found[key]=dict(frame=mark['frame'],figure=f,patch=mark['patch'],contrast=hi-lo)
                        if tag in src['holds']:
                            if hires is None:hires=raster(page,4)
                            optical[key]=probes(api,handle,hires,point)
                finally:page.close()
    finally:api.TessBaseAPIDelete(handle)
    require(len(found)==629)
    return dict(format='source-patches.1',revision=src['revision'],inputs=[SCOPE,INDEX,PANEL,MODEL,LEPT,ENGINE],
                authority='citation-only',permissions=[],patches=found,reads=optical)

PATCHES='2700efc1fe9cf17bf25e2c562d76fac1c1684683e35fc357883ae124937e3f97'
def build():
    from atlas_ocr import readings,INVENTORY
    h,p,src=inputs()
    u,layout,_=L.inputs()
    patches=bound('source-patches',PATCHES)
    require(patches['revision']==layout['revision']==src['revision'] and not patches['permissions']
            and patches['inputs']==[SCOPE,INDEX,PANEL,MODEL,LEPT,ENGINE])
    words=lexicon(u,layout);scans=readings(u,layout)
    pages=stored()['pages']
    anchors={q['id']:q for q in get('anchors')['keys']}
    original=src['approved']|src['holds']
    require(len(anchors)==len(original)==536 and anchors.keys()==original.keys())
    kept={};held={};seen=set()
    for tag,record in original.items():
        identity=record['identity'];k=record['unit'];text=u[k]['text']
        owner=h['owners'][identity];ref=p['references'][tag];scope=src['scopes'][record['scope']]
        require(h['aliases'][tag]==ref['identity']==identity and owner['key']==tag and not owner['permissions'])
        require(owner['status']==ref['status'] and owner['scope']==ref['scope']==record['scope'])
        require(owner['region']==u[k]['section']==scope['region'] and scope['citations'])
        require(anchors[tag]['unit']==k and anchors[tag]['kind']==record['kind'] and ref['unit']==k)
        require(record['source']==ref['source']==u[k]['pin'])
        frames=set();proof=[];conflict=False
        code=pin(tag.casefold())
        for mark in ref['observations']:
            token=g.checksum([tag,mark]);pt=patches['patches'][token]
            f,(x,y)=location(p,mark)
            require(pt['figure']==f and pt['patch']==mark['patch'] and pt['frame']==mark['frame'])
            require(token not in seen and f in scope['figures'] and tag in p['frames'][mark['frame']]['keys'])
            seen.add(token);frames.add(mark['frame'])
            if tag not in src['holds']:continue
            local=patches['reads'][token]
            scan=scans[src['plates'][f]['unit']]
            candidates={a['code'] for a in local}
            for layer in scan['layers']:
                w=layer['scale']
                for z in layer['words']:
                    if z[4]>=60 and z[0]<=x*w<z[2] and z[1]<=y*w<z[3] and re.fullmatch(r'[A-Za-z]+\d+[A-Za-z]?',z[5]):
                        candidates.add(pin(z[5].casefold()))
            conflict |= bool(candidates-{code})
            proof.append(dict(receipt=token,match=candidates=={code},evidence=sorted(candidates)))
        require(frames==set(owner['frames']))
        if tag not in src['holds']:continue
        require(record['reason']==owner['prior']==ref['prior'])
        heads=[q for q in pages[k]['headings'] if re.match('^'+re.escape(tag)+r'\b',text[q['start']:q['end']],re.I)]
        proofKey=None
        if len(heads)==1:
            a=heads[0]['start'];b=a+len(tag)
            key=locate(words[k],a,b)
            if key and key['allOptical'] and not any(key['indices'][0]<=i<key['indices'][1] for i,_ in pages[k]['exceptions']):
                proofKey=dict(title=heads[0]['token'],code=pin(text[a:b]),proof=key)
        if record['reason']=='partial':issue='partial'
        elif not frames:issue='unlocated'
        elif len(frames)>1:issue='multi-frame'
        elif conflict:issue='label-conflict'
        elif not proofKey:issue='heading'
        else:issue=None
        row=dict(unit=k,scope=record['scope'],source=g.checksum(record),owner=g.checksum(owner),observations=proof,
                 heading=proofKey,verdict=issue or 'frame-citation')
        if issue:held[identity]=row
        else:
            require(anchors[tag]['status']=='heading.anchors' and len(frames)==1)
            frame,=frames
            row.update(frame=frame,plate=p['frames'][frame]['plate'])
            kept[identity]=row
    require(seen==patches['patches'].keys() and len(kept)+len(held)==172)
    return dict(format='panel-source.1',revision=h['revision'],authority='citation-only',
        inputs=[INDEX,PANEL,PATCHES,SCOPE,LEXICON,REVIEW,INVENTORY],permissions=[],citations=kept,held=held)

CITATIONS="fa15b7fa11444b7ca877da23efda7c9d12c7058d0573476ece741938015947e3"
def verified():
    return bound('panel-source',CITATIONS)

class Reviewer:
    def __init__(self,revision):
        data=verified()
        require(revision==data['revision'] and data['permissions']==[])
        self._citations=data['citations']
    def locate(self,role,scope,key):
        require(role=='map-citations' and type(key) is str and key in self._citations)
        c=self._citations[key]
        require(scope==c['scope'])
        return dict(frame=c['frame'],figure=c['plate'],source=c['source'],receipt=g.checksum([CITATIONS,key,c]),
                    status='citation-only',permissions=[])
