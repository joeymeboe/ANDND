"""A new, source-only comparison pass. Keep disputed glyphs and prior layers intact."""
from collections import Counter
from copy import deepcopy
import re
from PIL import ImageOps
import numpy as np
import source_register38 as R
from atlas import g,require,L,pin
from atlas_rulebook import bound
import atlas_heading_cases as H
from atlas_ocr import FOLDER
W=R.W
K=H.W
P=W.P
NAME='source-lines40'
PARENTS=[R.LATEST,K.WRAPPED,K.INVENTORY,W.X.ENGINE,W.X.MODEL,W.X.LEPT,P.LEXICON,P.REVIEW,*K.FILES.values()]

def select(units,rev):
    marks={m['id']:m for m in P.trusted('atlas-claims',P.CLAIMS)['markers']}
    contexts=P.checked()['contexts']
    reg=R.current(rev)
    left={t:v for group in reg['groups'].values() for t,v in group['issues'].items() if v['need']}
    require(len(left)==340)
    for sid,row in R.O.verified()['rows'].items():
        c=contexts[sid];keys=set(row['markers'])&left.keys()
        if len(keys)!=1 or len(c['markers'])!=1:continue
        marker,=keys
        if left[marker]['need']['reason']!='continuous-run':continue
        cue=marks[c['markers'][0]]
        require(g.checksum(['cue-condition',c['unit'],cue['id']])==marker)
        if cue['mode']!='positive':continue
        k=c['unit'];s=units[k]['text'];a=c['start'];b=c['end']
        parsed=P.parse(s,a,b,[cue])
        if type(parsed)is str:continue
        terms,scope,end,directive=parsed
        if end!=b or directive or len(terms)!=1 or s[cue['offset']:cue['end']].lower()!='if':continue
        if re.search(r'\b(?:only|except|otherwise|unless|until|whether|when|instead|before|after|while)\b',s[a:b],re.I):continue
        require(pin(s[a:b])==c['sentence'])
        yield sid,dict(unit=k,marker=marker,group=row['group'],mode='positive',source=g.checksum(left[marker]),
            cue=(cue['offset'],cue['end']),terms=terms,scope=scope,whole=(a,b),permissions=[])

def build():
    units,l,path=L.inputs()
    pages=P.stored()['pages'];idx=P.lexicon(units,l)
    scans=K.readings(units,l)
    read=K.cropboxes(path)
    records={};retained=Counter()
    api=W.X.engine()
    def build_row(row):
        k=row['unit'];data=units[k];s=data['text'];a,b=row['whole'];page=pages[k]
        if any(a<=h['start']<b for h in page['headings']):return 'heading'
        if not s[b-1]=='.' or not s[a].isupper():return 'sentence'
        whole=K.locate(idx[k],a,b-1)
        if not whole:return 'alignment'
        lo,hi=whole['indices']
        layer=scans[k]['layers'][0]['words'];boxes=read(data['pdf'])
        fix=H.repair(s,((n,idx[k]['spans'][n]) for n in range(lo,hi)),layer,boxes)
        image=None
        for n in range(lo,hi):
            word=idx[k]['spans'][n]
            if word[5]=='optical' or n in fix:continue
            if word[5]!='glyph':return 'disputed'
            token=s[word[0]:word[1]]
            split=K.find(boxes,word[4],token)
            if not split or ''.join(t.replace('\u00ad','') for _,t in split[1:])!=token:return 'second-parser'
            proof=[]
            for box,part in split[1:]:
                hit=K.witness(layer,box,part)
                if hit:
                    proof.append(hit);continue
                if any(K.iou(r,box)>=300 and r[4]>=60 for r in layer):return 'conflicting-reading'
                if image is None:
                    p=pdf[data['pdf']-1]
                    try:image=W.X.raster(p,5)
                    finally:p.close()
                # Segment by the second parser, then confirm the physical
                # rectangle in the independent raster including adjacent text.
                rect=[round(t*5/3) for t in box]
                # Tall typesetting boxes can overlap the preceding and
                # following lines. Require one isolated ink band at the
                # center and reconstruct only that band from its pixel bounds.
                x0,y0,x1,y1=rect
                top=max(0,y0-23)
                ink=np.asarray(image.crop((x0,top,x1,y1+23)))<140
                occupied=np.flatnonzero(ink.any(axis=1))
                bands=np.split(occupied,np.flatnonzero(np.diff(occupied)>5)+1)
                center=(y1+y0)//2-top
                match=[band for band in bands if len(band) and band[0]<=center<=band[-1]]
                if len(match)!=1 or not 16<=len(match[0])<=46:return 'band'
                band=match[0];first=top+int(band[0]);last=top+int(band[-1])+1
                left=max(0,x0-264);top=first-7
                crop=image.crop((left,top,min(image.width,x1+264),last+7))
                patch=ImageOps.expand(crop,border=15,fill=255)
                found=W.X.words(*api,patch,5,7)
                goal=[x0-left+15,first-top+15,x1-left+15,last-top+15]
                hits=[r for r in found['words'] if K.iou(r,goal)>=500]
                if len(hits)!=1 or found.get('discarded') or hits[0][4]<75 or K.norm(hits[0][5])!=K.norm(part):
                    return 'crop'
                proof.append(dict(box=[box[0],round(first*3/5),box[2],round(last*3/5)],cut=g.checksum(found),n=g.checksum([data['pin'],box])))
            fix[n]=dict(index=split[0],witnesses=proof,parts=g.checksum(split))
        def exact(bounds):
            evidence=K.span(page,idx[k],s,*bounds,fix)
            if not evidence or evidence['missing']:return None
            return evidence
        parts=[exact(row[t]) for t in ('scope','cue','whole')]+[exact(row['terms'][0])]
        if not all(parts):return 'order'
        require(fix)
        return dict(row,scope=parts[0],cue=parts[1],whole=parts[2],terms=parts[3:],repairs=g.checksum(fix),
                    fragments=sum(len(v['witnesses']) for v in fix.values()))
    try:
        with L.pdf.PdfDocument(path) as pdf:
            for sid,row in select(units,l['revision']):
                evidence=build_row(row)
                if isinstance(evidence,str):retained[evidence]+=1
                else:records[sid]=evidence
    finally:api[0].TessBaseAPIDelete(api[1])
    return dict(format='source-lines.1',revision=l['revision'],rows=records,held=dict(retained),
        authority='source-only',inputs=PARENTS,permissions=[])

DIGEST='0236873053f604477842317031b5fc03436fc489b3ae42d0b8d8408a08b12447'
EDITION=g.checksum([R.LATEST,DIGEST])

def supplemental():
    data=bound(NAME,DIGEST)
    require(data['inputs']==PARENTS and data['authority']=='source-only' and not data['permissions'])
    return data

def current(revision):
    base=R.current(revision)
    d=supplemental()
    require(d['revision']==revision)
    base['inputs']=[R.LATEST,DIGEST]
    base['format']='source-register.3'
    for group in base['groups'].values():group['edition']=EDITION
    for sid,row in d['rows'].items():
        group=base['groups'][str(row['group'])]
        entry=group['issues'][row['marker']]
        require(entry['state']=='withheld' and entry['need']['reason']=='continuous-run' and
                g.checksum(entry)==row['source'] and not entry['permissions'] and not row['permissions'])
        entry.update(edition=DIGEST,need=None,originalHold=entry['need'],comparison=g.checksum([EDITION,sid,row]))
        counts=group['counts']
        counts['supplemented']+=1
        counts['heldConditions']-=1
        counts['without']-=1
    return base

class Reader:
    def __init__(self,revision):
        self._parent=R.CurrentReader(revision)
        self._data=current(revision)
    def bind(self,raw,role,group,head):
        old=self._parent.bind(raw,role,group,head)
        view=self._data['groups'][str(group)]
        offers={}
        for ticket in old.offers():
            key=g.checksum([EDITION,ticket])
            offers[key]=dict(ticket,proof=key,terms=[g.checksum([key,t]) for t in ticket['terms']])
        for sid,r in supplemental()['rows'].items():
            if r['group']!=group:continue
            entry=view['issues'][r['marker']]
            key=g.checksum([EDITION,head,role,group,sid,entry,r])
            offers[key]=dict(proof=key,terms=[g.checksum([key,v['pin']]) for v in r['terms']],
                             entries=[entry['token']],mode=r['mode'],permissions=[])
        return R.Bound(offers,head,view)
