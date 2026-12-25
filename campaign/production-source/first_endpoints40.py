"""Private literary crosswalk for the two directed studies. No game imports."""
from collections import defaultdict
from hashlib import sha256
import re
from PIL import ImageOps
import numpy as np
from atlas import L,g,require
from atlas_ocr import engine,words
from visual_review import poppler,raster
import intro_links as I
import first_visit40 as V
from region_sources38 import pin as map_pin

ADMISSION='c84b9f085d7b42a16733320ede38b6dd34fe73dd38c3d915089fa6049642925e'
WORLD='c5d4992a2d01e1b5347f281efdb1bce4ca3553ab431316d524fc385be78c7cb3'
FILE=V.OUTPUT.with_name('endpoints.json')
INPUTS=[ADMISSION,WORLD,I.DIGEST,V.W.AREA,V.C.R.INTRO,I.P.LEXICON,I.P.REVIEW,I.D.ASSIGNMENTS]
ROLE='map-citations'

def compare_heading(path,page,line,spans,boxes,name):
    # The text extract joins two identical numerals and punctuation. Keep
    # the second optical reading's disagreement even when the words align.
    text=page['text'];a,b=line['start'],line['end']
    raw=text[a:b].casefold()
    require(raw[:2].isdigit() and raw[0]==raw[1] and raw[2:4]=='. ' and raw[4:]==name.casefold())
    first,last=[x for x in spans if a<=x[0]<b]
    require(first[0:2]==[a,a+3] and first[5]=='glyph' and last[5]=='optical')
    left,right=first[4],last[4]
    token,=[(rect,t)for rect,t in boxes if I.iou(left,rect)>=100]
    require(token[1]==raw[:3])
    with L.pdf.PdfDocument(path) as doc:
        p=doc[page['pdf']-1]
        cl,_,_,ct=p.get_bbox();ml,_,_,mt=p.get_mediabox()
        readings=[]
        api=engine()
        try:
            for scale,image,dx,dy in [(6,raster(p,6),0,0),(5,poppler(path,page['pdf'],5),cl-ml,mt-ct)]:
                x0=round((left[0]/3+dx)*scale);y0=round((min(left[1],right[1])/3+dy)*scale)
                x1=round((right[2]/3+dx)*scale);y1=round((max(left[3],right[3])/3+dy)*scale)
                patch=ImageOps.expand(image.crop((x0-10,y0-8,x1+10,y1+8)),border=20,fill=255)
                reading=words(*api,patch,scale,7)
                code,title=reading['words']
                require(not reading.get('discarded') and title[4]>=90 and title[5].casefold()==raw[4:])
                readings.append(dict(reading=g.checksum(reading),number=code[5]==raw[:3],confidence=code[4]))
        finally:api[0].TessBaseAPIDelete(api[1])
        require(readings[1]['number'] and readings[1]['confidence']>=80 and not readings[0]['number'])
        rect=[round(v*8/3)+t for v,t in zip(left,[-11,-12,31,11])]
        mask=np.asarray(raster(p,8).crop(tuple(rect)))<145
        xs=np.flatnonzero(mask.any(axis=0))
        one,two,dot=np.split(xs,np.flatnonzero(np.diff(xs)>1)+1)
        require(len(one)==len(two)>len(dot))
        r,s=mask[:,one],mask[:,two]
        require(np.array_equal(np.flatnonzero(r.any(axis=1)),np.flatnonzero(s.any(axis=1))))
        overlap=int((r&s).sum()*1000//(r|s).sum())
        require(overlap>=850)
        return dict(secondary=g.checksum(token),renders=readings,ink=sha256(mask.tobytes()).hexdigest(),
                    overlap=overlap,conflict=True,numericOverride=False)

def build():
    visit=V.read(V.OUTPUT,ADMISSION)
    world=V.read(V.C.ROOT/'onward40.json',WORLD)
    require(world['inputs']['admission']==ADMISSION and world['authority']=='citation-only')
    require(not world['permissions'] and world['movement'] is world['placement'] is world['continuity'] is None)
    require(world['directions'].keys()==visit['onward'].keys())
    links=I.verified();src=V.read(V.BASE/'intro.json',V.C.R.INTRO)
    area=V.read(V.C.ROOT.parent/'intro.andnd',V.W.AREA)
    units,layout,path=L.inputs()
    rev=layout['revision']
    require(rev==links['revision']==visit['revision']==world['revision'])
    require(visit['scene']==links['scene']==world['scene'])
    pages=I.P.stored()['pages'];index=I.P.lexicon(units,layout);read=I.cropboxes(path)
    assigned=I.D.Index(rev)._index['places']
    section,={units[x['unit']]['section']for x in assigned.values()}
    heads=defaultdict(list)
    for uid,u in units.items():
        if u['section']!=section:continue
        for h in pages[uid]['headings']:
            label=I.LABEL.match(u['text'],h['start'],h['end'])
            if label:heads[label[1].upper()].append((uid,h))
    def support(uid,a,b):
        unit=units[uid]
        return I.support(pages[uid],index[uid],unit['text'],a,b,read(unit['pdf']))
    def at(pdf):
        uid,=[k for k,p in units.items()if p['pdf']==pdf]
        require(units[uid]['section']==section)
        return uid
    def code(place):return assigned[place]['tag'].split('.')[1].upper()
    def title(place):
        label=code(place)
        if len(heads[label])!=1:return None
        uid,h=heads[label][0];a=h['start']
        if h['status']!='located':return None
        number=support(uid,a,a+len(label));line=support(uid,a,h['end'])
        return dict(unit=uid,line=g.checksum(h),start=a,end=h['end'],number=number,whole=line)
    directory={}
    for key,item in visit['inventory'].items():
        place=item['place'];label=code(place)
        require(assigned[place]['record']==key and links['reverse'][key]['place']==place)
        candidate=title(place)
        directory[key]=dict(basis=g.checksum(item),title=candidate,subdivision=label[-1].isalpha(),
                            position=None,reader=None,permissions=[])
    # Complete paired citations include a directional reference in the
    # surrounding sentence. A display title never supplies a threshold.
    pairs={}
    for tid,t in visit['onward'].items():
        if not t['outgoing']:continue
        reverse=t['reverse'];op=visit['onward'][reverse]
        near,far=t['fromPlace'],t['toPlace']
        require((near,far,tid)==(op['toPlace'],op['fromPlace'],op['reverse']))
        require(t['kind']==op['kind'] and t['source']==op['source'])
        for key in (tid,reverse):
            item=world['directions'][key];ref=visit['onward'][key]
            require(item['opposite']==ref['reverse'] and item['outgoing'] is ref['outgoing'])
            require(not item['permissions'] and item['travel'] is item['landing'] is item['time'] is item['cost'] is None)
        local=title(near);remote=title(far)
        require(local['whole'])
        def sentence(pdf,a,b,target):
            uid=at(pdf);body=units[uid]['text']
            cite,=[(k,v) for k,v in links['references'].items() if v['unit']==uid and v['place']==target and a<=v['start']<v['end']<=b]
            require(body[a-1]==body[b]=='.' and body[a].isspace())
            span=support(uid,a+1,b)
            require(span and not cite[1]['permissions'])
            return dict(reference=cite[0],proof=span,source=units[uid]['pin'])
        if t['kind']=='encounter':
            board=area['encounter']['map']
            require(t['local']==board['entry']==area['encounter']['at'])
            origin,=[r['source'] for r in src['places'] if r['id']==t['local']]
            lo=units[local['unit']]
            require(origin['offset']==local['start'] and origin['hash']==lo['pin'])
            require(origin['cue'].casefold()==lo['text'][local['start']:local['end']].casefold())
            upstairs,=[v for v in board['floors'] if v['id']==board['encounter']['floor']]
            uid=remote['unit'];unit=units[uid]
            h,=[h for h in pages[uid]['headings'] if g.checksum(h)==remote['line']]
            require(not remote['number'] and not remote['whole'] and support(uid,h['start']+4,h['end']))
            number=compare_heading(path,unit,h,index[uid]['spans'],read(unit['pdf']),upstairs['name'])
            limit=min(v['start'] for v in pages[uid]['headings'] if v['start']>h['end'])
            require(all(at(p['pdf'])==uid and h['end']<p['start']<p['end']<=limit for p in t['source']))
            word=support(uid,3320,3329)
            require(word and unit['text'][3320:3329].casefold()=='staircase' and h['end']<3320<t['source'][0]['start'])
            forward=sentence(214,3600,3696,far)
            require(lo['pdf']==214 and local['end']<3600 and 'stair' in lo['text'][3601:3696].lower())
            extra=dict(origin=g.checksum(origin),name=g.checksum(upstairs['name']),optical=number,
                       continuation=word,reference=forward,reciprocal=None)
        else:
            require(t['kind']=='passage' and remote['whole'])
            forward=sentence(214,676,773,far)
            back=sentence(220,233,332,near)
            require(units[local['unit']]['pdf']==213 and units[remote['unit']]['pdf']==220)
            require([p['pdf'] for p in t['source']]==[214,220,220])
            require(676<t['source'][0]['start']<t['source'][0]['end']<773)
            require(233<t['source'][1]['start']<t['source'][1]['end']<332)
            extra=dict(reference=forward,reciprocal=back,optical=None)
        pairs[tid]=dict(opposite=reverse,near=local,far=remote,proof=extra,
                       previous=g.checksum([world['pairs'][tid],t,op]),permissions=[],placement=None,travel=None)
    require(len(pairs)==2 and len(directory)==57)
    return dict(format='opening.text.1',revision=rev,scene=visit['scene'],inputs=INPUTS,keys=directory,
                pairs=pairs,authority='citation-only',permissions=[])

PIN='fd2b6c8fb98ea03c19a8913cf7b2a6d962312f23bc06279fa8b8c1808950f5c8'

def inspect(role,revision,scene,token,world_claim):
    require(role==ROLE and type(token) is str and type(world_claim) is dict)
    d=V.read(FILE,PIN);world=V.read(V.C.ROOT/'onward40.json',WORLD)
    require((revision,scene)==(d['revision'],d['scene']) and d['inputs']==INPUTS)
    require(token in world['directions'])
    item=world['directions'][token];opposite=item['opposite']
    start=token if item['outgoing'] else opposite
    pair=d['pairs'][start];source=world['pairs'][start]
    require(pair['opposite']==(opposite if item['outgoing'] else token) and not pair['permissions'])
    expected=dict(receipt=map_pin([WORLD,token,item,source]),opposite=opposite,
                  boardStudy=bool(item['isolated']),permissions=[],travel=None,arrival=None,charge=None)
    require(g.encode(expected)==g.encode(world_claim))
    return dict(proof=g.checksum([PIN,token,world_claim,pair]),opposite=opposite,
                twoReferences=bool(pair['proof']['reciprocal']),titleMatch=bool(pair['proof']['optical']),
                digitConflict=bool(pair['proof']['optical']),permissions=[],placement=None,
                activation=None,travel=None,arrival=None,charge=None,duration=None)

def accept(role,revision,scene,token,world_claim,receipt):
    require(g.encode(receipt)==g.encode(inspect(role,revision,scene,token,world_claim)))
