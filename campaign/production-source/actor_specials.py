"""Isolated, profile-specific save effects following an attested trigger."""
import re
from math import floor,ceil

import atlas_ocr as opt
import atlas_resolutions as res
from atlas_effects import TYPES,select
from atlas import L,pin,require,g,trusted,ATLAS
from visual_review import corrected_box
from roster_v2 import sources,seal,BASE
from actor_fields import CONDITIONS,ROSTER

PROFILE='8958fa24191fb997b162774525c59ea1f432b41c004060a6e503077efd5cd804'
RECORD='actor-specials-v1.json'
DIE=re.compile(r'([1-9]\d?)d(4|6|8|10|12|20)')
DAMAGE=re.compile(r'Each creature takes ([1-9]\d?) \((\w{3,6})\) ([a-z]+) damage on a failed save, or half as much damage on a successful one\.')
END=re.compile(r'When the ([a-z]+) ends, ([^,]{1,64}) takes (\w{3,6}) ([a-z]+) damage\.')
CLOCK=re.compile(r'Otherwise, the effect lasts ([1-9]\d?) hours or until (.+)\.')
REPEAT=re.compile(r'(.+), it can repeat the saving throw, ending the effect on itself on a success\.')

def read(page,txt,project,text,frame,image,api,h,a,b):
    mapped=project(a,b)
    require(mapped)
    lines=L.boxes(page,txt,mapped)
    require(1<=len(lines)<=6 and all(-3<=y[1]-x[1]<=22 and abs(y[0]-x[0])<226 for x,y in zip(lines,lines[1:])))
    l,_,_,t=page.get_bbox()
    ml,_,_,mt=page.get_mediabox()
    primary=frame['words']
    proof=[]
    first=[];second=[]
    for ln in lines:
        x,y,x1,y1=corrected_box(page,ln,3,size=frame['size'])
        ids=sorted([j for j,(a1,b1,c1,d1,*_) in enumerate(primary)
          if x-5<=(a1+c1)/2<=x1+5 and y-1<=(b1+d1)/2<=y1+1],key=lambda j:primary[j][0])
        w=[primary[j] for j in ids]
        require(w)
        box=[floor(4*(min(q[0] for q in w)/3+l-ml-1.75)),floor(4*(min(q[1] for q in w)/3+mt-t-1.25)),
             ceil(4*(max(q[2] for q in w)/3+l-ml+1.75)),ceil(4*(max(q[3] for q in w)/3+mt-t+1.25))]
        require(0<=box[0]<box[2]<=image.width and 0<=box[1]<box[3]<=image.height)
        scan=opt.words(api,h,image.crop(box),4,7)
        w2=scan['words']
        require(w2 and not scan.get('discarded'))
        left=''.join(q[5] for q in w);right=''.join(q[5] for q in w2)
        require(left==right and min(t[4] for t in w+w2)>=60)
        numeric=lambda rows:[v[5] for v in rows if re.search('[0-9]',v[5])]
        require(numeric(w)==numeric(w2))
        require(all(v[4]>=80 for v in w+w2 if re.search('[0-9]',v[5])))
        proof.append(dict(indices=ids,secondary=scan['pixels'],box=box,confidence=min(v[4] for v in w+w2)))
        first.extend(w);second.extend(w2)
    literal=text[a:b]
    joined=''.join(q[5] for q in first)
    # Join only an end-of-line split, never repair other punctuation,
    # qualification or words in the source. Require identical line glyphs.
    for prev,nxt in zip(proof,proof[1:]):
        tail=primary[prev['indices'][-1]][5]
        head=primary[nxt['indices'][0]][5]
        if tail.endswith('-') and tail[:-1]+head in literal:
            joined=joined.replace(tail+head,tail[:-1]+head,1)
    return joined,first,second,dict(span=[a,b],raw=pin(literal),reading=pin(joined),lines=proof)

def compile_case(row,profile,title,unit,reader,prior):
    raw=unit['text']
    a,b=row['offset'],row['end']
    stop=profile['evidence']['end']
    require(profile['evidence']['start']<=a<b<stop and raw[b:stop])
    end=raw.index('.',b,stop)+1
    suffix=raw[b:end]
    records=[]
    def clause(start,finish,pattern=None):
        require(a<=start<finish<=stop)
        joined,first,second,proof=reader(start,finish)
        records.append(proof)
        source=raw[start:finish]
        if pattern:
            m=pattern.fullmatch(source)
            require(m)
            n=2 if pattern==DAMAGE else 3
            dice=[]
            for ws in [first,second]:
                die,=[v for v in ws if DIE.fullmatch(v[5].strip('()'))]
                require(die[4]>=80)
                dice.append(die[5].strip('()'))
            die=dice[0]
            require(dice[1]==die and len(m[n])==len(die) and all(s==v or s.isalpha() and v.isdigit()
                    for s,v in zip(m[n],die)))
            source=source[:m.start(n)]+die+source[m.end(n):]
        require(joined.replace('’',"'")==source.replace(' ','').replace('’',"'"))
        return source
    clause(a,end)
    def following(count):
        p=end
        for i in range(count):
            left=p+1
            require(raw[p]==' ')
            p=raw.index('.',left,stop)+1
        return left,p
    if suffix=='.':
        require(not prior and re.search(r'\bmakes? a $',raw[:a]))
        phrase=clause(*following(1),DAMAGE)
        m=DAMAGE.fullmatch(phrase)
        payload=select(', taking '+phrase[len('Each creature takes '):],0)
        require(m and payload and m[3]==payload['category'])
        del payload['end']
        result=dict(kind='fraction',formula=payload)
    elif suffix==' or be cursed.':
        require(prior and prior['record']==row['record'] and prior['branches'][0]['condition']=='reference'
                and prior['branches'][0]['end']==end and not prior['branches'][1])
        state=clause(*following(1))
        until=clause(*following(2))
        require(state.startswith('While cursed, the target ') and until.startswith('The curse lasts until '))
        last=clause(*following(3),END)
        effect=END.fullmatch(last)
        require(effect[1]=='curse' and effect[2] in [title['title'],*title['ambiguous']] and effect[4] in TYPES)
        count,sides=map(int,DIE.fullmatch(effect[3]).groups())
        require(1<=count<=20)
        both=re.fullmatch(r'While cursed, the target is ([a-z]+) and ([a-z]+)\.',state)
        statuses=list(both.groups()) if both else []
        require(set(statuses)<=CONDITIONS)
        result=dict(kind='lasting',condition=pin(state),statuses=statuses,until=pin(until),
                    aftermath=dict(number=count,sides=sides,category=effect[4],recipient=profile['id']))
    else:
        require(not prior and raw[:a].endswith(res.SUCCEED))
        condition=re.fullmatch(r' against [a-z ]+ or be ([a-z]+)\.',suffix)
        require(condition and condition[1] in CONDITIONS)
        repeat=REPEAT.fullmatch(clause(*following(3)))
        duration=CLOCK.fullmatch(clause(*following(4)))
        require(repeat and duration)
        result=dict(kind='repeat',condition=condition[1],retry=pin(repeat[1]),
                    duration=3600*int(duration[1]),early=pin(duration[2]))
    return dict(source=profile['id'],profile=seal(profile),decision=row['id'],record=row['record'],unit=row['unit'],
                position=unit['pin'],prior=seal(prior) if prior else None,spans=records,result=result)

def build():
    src=sources()
    cast=trusted('roster-v2',ROSTER)
    profiles=trusted('profiles',PROFILE)['profiles']
    prior=res.verified()
    rules={q['id']:q for q in trusted('atlas',ATLAS)['rules']}
    units,layout,path=L.inputs()
    frames=opt.readings(units,layout)
    meta={q['unit']:q for q in layout['units']}
    cases=[]
    api,h=opt.engine()
    try:
        with L.pdf.PdfDocument(path) as doc:
            for p in cast['profiles']:
                if p['trait'] is None:continue
                row=rules[p['trait']]
                record,=[x for x in profiles if x['id']==p['id']]
                require(record['binding']==row['id'] and row['checks']==[record['effect']['check']])
                if row['checks'][0]['kind']!='save':continue
                k=p['unit'];u=units[k]
                require(row['unit']==k and row['scope']=='audience' and row['state']=='bounded')
                title,=[q for q in src['roster-review']['entries'] if q['id']==p['id']]
                page=doc[u['pdf']-1];txt=page.get_textpage()
                image=opt.poppler(path,u['pdf'],4)
                try:
                    bounded=txt.get_text_bounded()
                    require(pin(bounded)==meta[k]['comparison'])
                    glyphs=''.join(chr(L.raw.FPDFText_GetUnicode(txt,i)) for i in range(txt.count_chars()))
                    project=L.correspondence(u['text'],bounded,glyphs,meta[k]['disagreements'])
                    def reader(a,b):return read(page,txt,project,u['text'],frames[k]['layers'][0],image,api,h,a,b)
                    cases.append(compile_case(row,p,title,u,reader,prior['branches'].get(row['id'])))
                finally:image.close();txt.close();page.close()
    finally:api.TessBaseAPIDelete(h)
    return dict(format=1,authority='rehearsal-only',permissions=[],revision=layout['revision'],
                inputs=[PROFILE,ROSTER,ATLAS,opt.INVENTORY,res.RESOLUTIONS],cases=cases)
