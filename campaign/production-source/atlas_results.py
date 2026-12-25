"""Pair interval rows to original result cells in a private editor.

Two readers must agree on the text and spatial assignment. Never ask a random
source for a roll. The only numeric evaluation is of a complete, corroborated
die token using supplied fixture faces. A result citation confers no effect.
"""
from collections import defaultdict
import re
import pdfplumber
import atlas_ocr as O
from math import floor,ceil
from atlas import g, L, require, trusted, pin
from atlas_claims import TABLES
from atlas_ocr import FOLDER, INVENTORY, readings
from atlas_tables import values

def flat(s):
    return ''.join(s.split()).replace('–','-')

def primary(page,text,t):
    left,_,_,top=text.get_charbox(t['index'])
    physical=''.join(chr(L.raw.FPDFText_GetUnicode(text,i)) for i in range(text.count_chars()))
    starts=[text.get_charbox(r['locator'])[3] for r in t['rows']]
    # One column. Exclude the adjoining column even if the PDF stream
    # interleaves both columns and places the result before the die.
    chars=[]
    for i,c in enumerate(physical):
        if c.isspace():continue
        x,y,r,h=text.get_charbox(i)
        if left-8<=x<left+228 and starts[-1]-50<h<=top+4:
            chars.append((h,x,i,c,r))
    return chars,starts,left,top,physical

def assemble(chars,anchors,margin):
    # Group by the nearest printed baseline before considering the text.
    lines=[]
    for h,x,i,c,r in sorted(chars,reverse=True):
        if not lines or lines[-1][0]-h>margin:lines.append((h,[]))
        lines[-1][1].append((x,i,c,r))
    cells=defaultdict(list)
    for h,row in lines:
        row.sort()
        surface=flat(''.join(c for x,i,c,r in row))
        if not surface:continue
        hits=[i for i,y in enumerate(anchors) if abs(h-y)<5]
        if len(hits)>1:return {}
        if hits:which=hits[0]
        else:
            above=[i for i,y in enumerate(anchors) if y>h]
            if not above:continue
            which=above[-1]
            # Last line of a cell must not absorb the next paragraph.
            if which==len(anchors)-1:
                if not cells[which] or cells[which][-1][0]-h>16:break
                if row[0][0]<cells[which][0][1][0][0]+5:
                    cells.pop(which,None)
                    break
        cells[which].append((h,row))
    return cells

def formula(s):
    # No implicit bonus, alternate formulas, dice embedded in prose,
    # arithmetic, etc. Only a leading standalone die quantity is interpreted.
    m=re.fullmatch(r'([1-9]\d?)d(4|6|8|10|12|20)(?: +\+ +([1-9]\d?))? +([A-Za-z]+(?: +[A-Za-z]+)*)',s)
    if not m or re.search(r'\b(?:or|plus|minus|times|and|each|per)\b',m[4],re.I):return None
    return [int(m[1]),int(m[2]),int(m[3] or 0)]

def secondary(other,x,top,low):
    # PDFMiner characters use media coordinates and full font ascents.
    chars=[]
    for i,c in enumerate(other.chars):
        if not c['text'].strip():continue
        l,h,r=c['x0'],c['y1'],c['x1']
        if x-8<=l<x+228 and low-50<h<=top+6:
            chars.append((h,l,i,c['text'],r))
    return chars

def original(lines):
    return flat(''.join(c for h,row in lines for x,i,c,r in row))

def recount(page,tx,ids,text,request):
    api,handle,image=request()
    ml,mb,mr,mt=page.get_mediabox()
    boxes=[tx.get_charbox(i) for i in ids]
    x,y,r,h=[op(v) for op,v in zip((min,min,max,max),zip(*boxes))]
    bounds=[floor(4*(x-ml-2)),floor(4*(mt-h-2)),ceil(4*(r-ml+2)),ceil(4*(mt-y+2))]
    require(0<=bounds[0]<bounds[2]<=image.width and 0<=bounds[1]<bounds[3]<=image.height)
    check=O.words(api,handle,image.crop(bounds),4,7)
    surface=' '.join(p[5] for p in check['words'])
    return dict(region=bounds,image=check['pixels'],agrees=surface==text and not check.get('discarded'),
                score=min((p[4] for p in check['words']),default=-1))

def one(page,tx,other,t,frame,request):
    chars,starts,x,top,physical=primary(page,tx,t)
    a=assemble(chars,[top,*starts],7)
    b=assemble(secondary(other,x,top,starts[-1]),[top,*starts],5)
    head=original(a.get(0,[]))
    separators=[physical[r['end']:r['end']+1]==':' for r in t['rows']]
    consistent=not any(separators) or all(separators)
    agrees=consistent and head==original(b.get(0,[])) and head.lower().startswith('d'+str(t['faces']))
    cells=[]
    cl,cb,cr,ct=page.get_bbox()
    for j,row in enumerate(t['rows'],1):
        label=flat(physical[row['locator']:row['end']])
        first=a.get(j,[]);second=b.get(j,[])
        left,right=original(first),original(second)
        reasons=[]
        if not agrees:reasons.append('inconsistent-labels' if not consistent else 'heading')
        if not left.startswith(label) or len(left)<=len(label):reasons.append('column')
        if left!=right:reasons.append('readers')
        ids=[i for h,line in first for _,i,_,_ in line]
        digits=[i for i in range(row['locator'],row['end']) if not physical[i].isspace()]
        if ids[:len(digits)]!=digits:reasons.append('origin')
        if not first or len(first)!=len(second):reasons.append('lines')
        ids=ids[len(digits):]
        if any(p>=q for p,q in zip(ids,ids[1:])):reasons.append('order')
        text='';proof=[];ocr=[]
        if not reasons:
            for h,line in first:
                body=[v for v in line if v[1] in ids]
                if not body:reasons.append('blank');continue
                k,l=body[0][1],body[-1][1]+1
                token=physical[k:l]
                if flat(token)!=flat(''.join(v[2] for v in body)):reasons.append('fragment')
                text+=' '+token
                left_edge=body[0][0];right_edge=max(v[3] for v in body)
                matching=sorted((w[0],n,w) for n,w in enumerate(frame['words'])
                     if left_edge-1<=(w[0]+w[2])/6+cl<=right_edge+1 and abs(ct-(w[1]+w[3])/6-h+4)<5)
                proof.append([k,l,pin(token),[p[1] for p in matching]])
                ocr.extend(p[2] for p in matching)
        text=text.strip()
        exact=bool(ocr) and flat(text)==flat(''.join(w[5] for w in ocr))
        candidate=formula(text)
        confirm=None
        if candidate and exact and not reasons and len(proof)==1 and formula(' '.join(w[5] for w in ocr))==candidate:
            confirm=recount(page,tx,ids,text,request)
        checked=candidate if confirm and confirm['agrees'] and confirm['score']>=80 else None
        cells.append(dict(interval=g.checksum(row),basis=g.checksum([left,right]),problems=reasons,
          location=row['locator'],optical=exact and not reasons,
          spans=proof if not reasons else [],result=pin(text) if not reasons else None,
          count=checked,confirmation=confirm))
    return dict(heading=pin(head) if agrees else None,dice=g.checksum(t),rows=cells)

def build():
    units,layout,path=L.inputs()
    tables=trusted('atlas-tables',TABLES)
    require(tables['revision']==layout['revision'])
    frames=readings(units,layout)
    eligible=[(s['unit'],t) for s in tables['sections'] for t in s['dice'] if t['state']=='intervals']
    pages=sorted({units[k]['pdf'] for k,t in eligible})
    found={}
    from contextlib import ExitStack
    with L.pdf.PdfDocument(path) as doc,pdfplumber.open(path,pages=pages) as book,ExitStack() as stack:
        api,h=O.engine()
        stack.callback(api.TessBaseAPIDelete,h)
        rasters={}
        def optical(n):
            if n not in rasters:
                rasters[n]=O.poppler(path,n,4)
                stack.callback(rasters[n].close)
            return api,h,rasters[n]
        for k,t in eligible:
            n=units[k]['pdf']
            page=doc[n-1];tx=page.get_textpage()
            try:
                other,=[p for p in book.pages if p.page_number==n]
                section=one(page,tx,other,t,frames[k]['layers'][0],lambda:optical(n))
                section.update(unit=k,source=units[k]['pin'])
                key=g.checksum([k,t])
                require(key not in found)
                found[key]=section
            finally:tx.close();page.close()
    return dict(format='cell.1',revision=layout['revision'],authority='comparison',parents=[TABLES,INVENTORY],
                permissions=[],tables=found)

CELLS='2f024f4ca18811b16bc3a9b92cfe87ca763d9d480bbb98df483dff1fad5f6138'

def read():
    g.src.ensure_private(FOLDER,True)
    f=FOLDER/'cells.json'
    g.src.ensure_private(f)
    require(g.digest(f)==CELLS)
    return g.read(f)

class Reader:
    """Editor lookup with a receipt bound to the source and selected row."""
    def __init__(self,role,revision):
        self._book=read()
        require(role=='editor' and self._book['revision']==revision)
        self._dice={g.checksum([s['unit'],d]):d for s in trusted('atlas-tables',TABLES)['sections']
                    for d in s['dice'] if d['state']=='intervals'}
        require(self._dice.keys()==self._book['tables'].keys())

    def reference(self,key,face):
        require(type(key) is str and key in self._dice)
        table=self._dice[key]
        row=values(table,face)
        entry=self._book['tables'][key]
        require(entry['dice']==g.checksum(table))
        cell,=[v for v in entry['rows'] if v['location']==row]
        require(cell['result'] is not None and not cell['problems'] and entry['heading'])
        return dict(table=key,face=face,reference=cell['result'],quantity=cell['count'] is not None,
                    receipt=g.checksum([CELLS,key,face,cell]),permissions=[])

    def quantity(self,ticket,faces):
        require(type(ticket) is dict and type(faces) is list)
        real=self.reference(ticket.get('table'),ticket.get('face'))
        require(real['quantity'] and g.encode(ticket)==g.encode(real))
        row=values(self._dice[real['table']],real['face'])
        cell,=[v for v in self._book['tables'][real['table']]['rows'] if v['location']==row]
        n,sides,plus=cell['count']
        require(len(faces)==n and all(type(f) is int and 1<=f<=sides for f in faces))
        return dict(receipt=g.checksum([ticket,faces]),comparison=sum(faces)+plus,permissions=[])
