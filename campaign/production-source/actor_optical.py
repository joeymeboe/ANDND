"""A separate, additive rehearsal supplement for damaged numerical clauses.

Keep the previous score and field packets immutable. Require an aligned whole
line from the optical inventory, a new crop of a second raster and an exact
grammar. A line match gives no authority to apply an effect or place an actor.
"""
from collections import Counter,defaultdict
from math import floor,ceil
import re

from actor_fields import A,g,L,ROSTER,CONDITIONS,RATING,SAVES,require,pin,text_at,optical
from visual_review import corrected_box

SOURCE='6351945ec7439bda9a289a5b8c19ffdf950f7a5e7563795961a7e9204fae7ff9'
RECORD='actor-lines-v1.json'
HEAD={'rating':'Challenge','save':'Saving Throws','sense':'Senses','ward':'Condition Immunities'}
SENSES=re.compile(r'Senses (?:blindsight ([1-9]\d{0,2}) ft\. \(blind beyond this radius\), )?passive Perception ([1-9]\d?)')
SAVE=re.compile(r'(Str|Dex|Con|Int|Wis|Cha) ([+-][1-9][0-9]?|\+0)')

def reading(api,h,page,txt,frame,doc,indices):
    first,=L.boxes(page,txt,indices)
    x,y,right,bottom=corrected_box(page,first,3,size=frame['size'])
    words=frame['words']
    # Restrict the horizontal search to one column. Only the continued
    # lists ending in a comma are permitted to join a second printed line.
    seq=sorted([i for i,(l,t,r,b,*_) in enumerate(words)
                if x-5<=(l+r)/2<=x+3*230 and y-1<=(t+b)/2<=bottom+1],key=lambda i:words[i][0])
    require(seq and words[seq[0]][0]>=x-10 and words[seq[0]][0]<right)
    rows=[seq]
    if words[seq[-1]][5].endswith(','):
        left,top=words[seq[0]][:2]
        extra=sorted([i for i,(l,t,r,b,*_) in enumerate(words)
                      if left-6<=(l+r)/2<=left+3*235 and top+26<=(t+b)/2<=top+54],key=lambda i:words[i][0])
        require(extra)
        rows.append(extra)
    l,b,r,t=page.get_bbox()
    ml,mb,mr,mt=page.get_mediabox()
    original=[]
    checked=[]
    proof=[]
    for row in rows:
        w=[words[i] for i in row]
        box=[floor(4*(min(q[0] for q in w)/3+l-ml-1.75)),floor(4*(min(q[1] for q in w)/3+mt-t-1.25)),
             ceil(4*(max(q[2] for q in w)/3+l-ml+1.75)),ceil(4*(max(q[3] for q in w)/3+mt-t+1.25))]
        require(0<=box[0]<box[2]<=doc.width and 0<=box[1]<box[3]<=doc.height)
        local=optical.words(api,h,doc.crop(box),4,7)
        require(local['words'])
        conf=min(q[4] for q in w+local['words'])
        original.extend(q[5] for q in w)
        checked.extend(q[5] for q in local['words'])
        proof.append(dict(indices=row,pixels=local['pixels'],bounds=box,confidence=conf))
    require(original==checked and min(q['confidence'] for q in proof)>=80)
    return ' '.join(original),proof

def parse(kind,literal,body,base,previous,rank):
    require(literal.startswith(HEAD[kind]+' '))
    if kind=='rating':
        m=RATING.fullmatch(literal)
        source=re.search(r'Challenge ([0-9/]+)\b',body)
        require(m and source and source[1]==m[1])
        band=1 if '/' in m[1] else int(m[1])
        require(1<=band<=20)
        return [dict(kind=kind,band=band)]
    if kind=='save':
        out=[]
        scores={s['ability']:s['value'] for s in base['scores']}
        for part in literal[len(HEAD[kind])+1:].split(', '):
            m=SAVE.fullmatch(part)
            require(m)
            name=SAVES[m[1]]
            require(all(q['name']!=name for q in out))
            require((scores[name]-10)//2+2+(rank-1)//4==int(m[2]))
            out.append(dict(kind=kind,name=name,ability=name,multiple=1,total=int(m[2])))
        require(len(out)==sum(q['kind']==kind for q in base['holds']))
        return out
    if kind=='ward':
        parts=literal[len(HEAD[kind])+1:].split(', ')
        require(len(parts)==len(set(parts)) and set(parts)<=CONDITIONS)
        return [dict(kind=kind,conditions=sorted(parts))]
    require(kind=='sense')
    m=SENSES.fullmatch(literal)
    require(m)
    out=[]
    if previous['passive']:
        require(previous['passive']['value']==int(m[2]))
    else:
        out.append(dict(kind='passive',value=int(m[2])))
    if m[1]:
        out.append(dict(kind=kind,sense='blindsight',feet=int(m[1]),limit='blind-beyond'))
    return out

def build():
    units,layout,path=L.inputs()
    data=A.trusted('actor-fields-v1',SOURCE)
    frames=optical.readings(units,layout)
    locations={q['unit']:q for q in layout['units']}
    originals={p['id']:p for p in A.trusted('roster-v2',ROSTER)['profiles']}
    out=[]
    group=defaultdict(list)
    for p in data['profiles']:
        kinds={q['kind'] for q in p['holds'] if q['kind'] in HEAD}
        if not any(q['kind']=='rating' for q in p['features']):kinds.add('rating')
        if kinds:group[p['unit']].append((p,kinds))
    api,h=optical.engine()
    try:
        with L.pdf.PdfDocument(path) as doc:
            for k,targets in group.items():
                unit=units[k]
                page=doc[unit['pdf']-1]
                txt=page.get_textpage()
                image=optical.poppler(path,unit['pdf'],4)
                try:
                    glyphs=''.join(chr(L.raw.FPDFText_GetUnicode(txt,i)) for i in range(txt.count_chars()))
                    project=L.correspondence(unit['text'],txt.get_text_bounded(),glyphs,locations[k]['disagreements'])
                    frame=frames[k]['layers'][0]
                    for p,kinds in targets:
                        prev=originals[p['owner']]
                        body=text_at(unit,prev['evidence'])
                        rank=next((f['band'] for f in p['features'] if f['kind']=='rating'),None)
                        for kind,title in HEAD.items():
                            if kind not in kinds:continue
                            require(body.count(title)==1 and not any(f['kind']==kind for f in p['features']))
                            first=body.index(title)+prev['evidence']['start']
                            indices=project(first,first+len(title))
                            literal,lines=reading(api,h,page,txt,frame,image,indices)
                            additions=parse(kind,literal,body,p,prev,rank)
                            if kind=='rating':rank=additions[0]['band']
                            out.append(dict(owner=p['owner'],unit=k,kind=kind,profile=p['source'],
                                            header=indices,source=unit['pin'],lines=lines,
                                            literal=pin(literal.encode()),additions=additions))
                finally:
                    image.close()
                    txt.close()
                    page.close()
    finally:api.TessBaseAPIDelete(h)
    return dict(format=1,purpose='isolated-rehearsal',parent=SOURCE,reading=optical.INVENTORY,
                permissions=[],records=out)

def summary(obj):
    rows=obj['records']
    added=[f for q in rows for f in q['additions']]
    return dict(rows=len(rows),lines=sum(len(q['lines']) for q in rows),
                profiles=len({q['owner'] for q in rows}),added=dict(Counter(f['kind'] for f in added)),
                positiveImmunities=sum(len(f.get('conditions',[])) for f in added),
                minimumConfidence=min(w['confidence'] for q in rows for w in q['lines']),runtimePermissions=0)

if __name__=='__main__':
    try:
        obj=build()
        print(summary(obj))
        print(optical.seal(g.WORK,RECORD,obj))
    except Exception:
        raise SystemExit('Comparison unavailable.')
