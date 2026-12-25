"""Retain only evidenced die intervals. Never roll or execute row effects."""
from collections import Counter
from hashlib import sha256
import re
import atlas as a
from atlas import require,g,L

DIE=re.compile(r'\bd(4|6|8|10|12|20|100)\b',re.I)
ROW=re.compile(r'(?m)^[ \t]*([0-9]{1,3})(?:[–-](\d{1,3}))?(?![\w–-])')
LEVEL=re.compile(r'\bDC\s?(\d{1,2})\b')
def values(header,total):
    require(type(total) is int and header['state']=='intervals' and 1<=total<=header['faces'])
    hits=[r for r in header['rows'] if r['first']<=total<=r['last']]
    require(len(hits)==1)
    return hits[0]['locator']

def grid(page,text,glyphs,at,faces,raster):
    x,_,_,y=text.get_charbox(at)
    prev=0
    found=[]
    for entry in ROW.finditer(glyphs,at,min(len(glyphs),at+3200)):
        first,last=int(entry[1]),int(entry[2] or entry[1])
        start=entry.start(1)
        left,bottom,right,top=text.get_charbox(start)
        if abs(left-x)>9 or y-top<6:
            continue
        drop=y-top
        if drop<=prev+4 or drop>prev+104:
            break
        bounds=L.boxes(page,text,range(start,entry.end()))
        if len(bounds)!=1: break
        l,t,r,b=bounds[0]
        region=raster.crop((2*l,2*t,2*r,2*b))
        low,high=region.getextrema()
        found.append(dict(first=first,last=last,locator=start,end=entry.end(),box=bounds[0],
                          raster=sha256(region.tobytes()).hexdigest(),contrast=high-low))
        prev=drop
        if last>=faces:
            break
    return found

def levels(unit,physical,layout,compare):
    # Match an explicit DC at its source offset. Retain the prose separately.
    result=[]
    canonical={c['offset']:c for c in unit['checks'] if c['check']['kind']!='passive'}
    lookup=L.correspondence(unit['text'],compare,physical,layout['disagreements'])
    for m in LEVEL.finditer(unit['text']):
        identity=canonical.pop(m.start(),{}).get('reviewed')
        start=m.start(); ids=lookup(start,m.end())
        before=unit['text'][max(0,start-30):start]; after=unit['text'][m.end():m.end()+100]
        # Reconstruct spelling noise for routing only. No inferred skill, DC
        # or save authorizes resolution.
        norm=''.join(c for c in after.lower() if c.isascii() and c.isalpha())
        if identity: family='reviewed'
        elif re.search(r'escape\s*$',before,re.I): family='escape'
        elif re.search(r'(spell|save)\s*$',before,re.I): family='profile'
        elif re.match(r'\s*\)',after): family='parenthetical'
        elif any(norm.startswith(x.lower()) for x in g.src.ABILITIES.values()): family='ability'
        else: family='context'
        require(not identity or ids)
        result.append(dict(offset=start,end=m.end(),dc=int(m[1]),indices=ids,reference=identity,
                           family=family,mode='compare-only' if identity else 'withheld'))
    require(not canonical)
    return result

def build():
    data,layout,path=L.inputs()
    sections=[]
    with L.pdf.PdfDocument(path) as doc:
        for row in layout['units']:
            u=data[row['unit']]
            if not (LEVEL.search(u['text']) or DIE.search(u['text'])):continue
            page=doc[u['pdf']-1]
            text=page.get_textpage()
            try:
                glyphs=''.join(chr(L.raw.FPDFText_GetUnicode(text,i)) for i in range(text.count_chars()))
                compare=text.get_text_bounded()
                require(a.pin(compare)==row['comparison'])
                dc=levels(u,glyphs,row,compare)
                headers=[]
                if DIE.search(glyphs):
                    bm=page.render(scale=2)
                    try:raster=bm.to_pil().convert('L')
                    finally:bm.close()
                    for m in DIE.finditer(glyphs):
                        faces=int(m[1]); at=m.start()
                        ranges=grid(page,text,glyphs,at,faces,raster)
                        seq=[n for r in ranges for n in range(r['first'],r['last']+1)]
                        complete=(len(ranges)>=2 and seq==list(range(1,faces+1))
                                  and all(r['contrast']>=10 and r['first']<=r['last'] for r in ranges))
                        tail=glyphs[m.end():].split('\n',1)[0].strip()
                        # A zero-width heading or an adjacent second die needs
                        # separate column attribution. Require lexical agreement
                        # with the original plain layer as well.
                        start=glyphs.rfind('\n',0,at)+1
                        clean_start=not glyphs[start:at].strip()
                        separate=not re.search(r'\+\s*d\d',tail,re.I)
                        left=L.clean(u['text'])[0]
                        motif=L.clean(glyphs[at:ranges[-1]['end']])[0] if ranges else ''
                        exact=bool(motif) and left.count(motif)==1
                        headers.append(dict(index=at,faces=faces,rows=ranges,
                            start=clean_start,separate=separate,unique=exact,
                            state='intervals' if complete and separate and clean_start and exact else 'withheld'))
                sections.append(dict(unit=u['id'],pin=u['pin'],comparison=row['comparison'],
                                     difficulties=dc,dice=headers))
            finally:
                text.close()
                page.close()
    return dict(authority='authoring-only',revision=layout['revision'],sections=sections,permissions=[])
