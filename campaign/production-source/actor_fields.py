"""Evidence-bound profile supplement. Private rehearsal only, no placement authority."""
from collections import Counter,defaultdict
from hashlib import sha256
import re

from campaign.conversion.batches import SKILLS
import roster_v2 as r
import atlas_ocr as optical
from atlas_ocr import g,L,require
from visual_review import corrected_box
from profile_thresholds import text_at,RATING,ROSTER,A

PARENT='actor-fields-v1.json'
NAMES={name:k for k,skills in SKILLS.items() for name in skills}
SAVES={a.title():a for a in r.ABILITIES}
BONUS=re.compile(r'\b('+'|'.join(map(re.escape,sorted(set(NAMES)|set(SAVES))))+r') ([+-]) *([0-9]{1,2}|[a-zA-Z])\b')
SPELL=re.compile(r'\bability is (Intelligence|Wisdom|Charisma) \(spell save DC ([0-9]{1,2})\b')
SLOTS=re.compile(r'\b([1-9])(st|nd|rd|th) level \(([1-9]) (slots?)\)')
WARD=re.compile(r'\bCondition Immunities ([a-z ,]+) Senses\b')
CONDITIONS=frozenset('blinded charmed deafened exhaustion frightened grappled incapacitated invisible paralyzed petrified poisoned prone restrained stunned unconscious'.split())
VISION=re.compile(r'\bSenses (darkvision|blindsight|tremorsense|truesight) ([1-9]\d{0,2}) ft\., passive Perception ([0-9]+)\b')
KEEN=re.compile(r'\bKeen [A-Za-z ]{1,30}\. [^.!?]{1,64} has advantage on Wisdom \(Perception\) checks that rely on ((?:sight|hearing|smell)(?:(?:, |, or | or | and )(?:sight|hearing|smell))*)\.')
STILL=re.compile(r'\bFalse Appearance\. While [^.!?]{1,64} remains motionless, (?:it|he|she) is indistinguishable from [^.!?]{1,64}\.')
MODES=re.compile(r'\b(climb|fly|swim|burrow) ([1-9][0-9]{0,2}) ft\.')
SCORE=re.compile(r'([1-9]\d?)\(([+-][0-9])\)')
pin=lambda b:sha256(b).hexdigest()

def grade(words):
    """Both printed numerals must be visible. Never infer either from the other."""
    value=''.join(x[5] for x in words)
    m=SCORE.fullmatch(value)
    result=None
    if m and int(m[1])<=30 and (int(m[1])-10)//2==int(m[2]):
        result=(int(m[1]),int(m[2]))
    return dict(recognized=result and list(result),confidence=min((x[4] for x in words),default=0),
                token=pin(value.encode()))

def agree(rows):
    candidates={tuple(t['recognized']) for t in rows if t['recognized'] is not None}
    methods={t['renderer'] for t in rows if t['recognized'] and t['confidence']>=60}
    if len(candidates)!=1 or methods!={'pdfium','poppler'}:
        return None
    value,bonus=candidates.pop()
    require(1<=value<=30 and bonus==(value-10)//2)
    return value

def scores_from_pixels(p,unit,projection,page,txt,frame,api,handle,image,pop):
    out=[]
    for row in p['scores']:
        ref=row['evidence']
        v=text_at(unit,ref)
        glyphs=projection(ref['start'],ref['end'])
        bounds=L.boxes(page,txt,glyphs)
        require(len(bounds)==2 and len(glyphs) in (5,6))
        # The ability abbreviation and score occupy different baselines.
        # Require the start of the actual numerical row below the heading.
        a,b=bounds
        require(b[1]>a[1] and abs(a[0]+a[2]-b[0]-b[2])<=16)
        x,y,right,bottom=corrected_box(page,b,3,size=frame['size'])
        words=[w for w in frame['words'] if x-4<=(w[0]+w[2])/2<=right+4
               and y-5<=(w[1]+w[3])/2<=bottom+5]
        candidates=[dict(renderer='pdfium',scale=3,box=[x,y,right,bottom],**grade(words))]
        # Fixed sampling windows on independent page renderers. A failed read
        # yields no vote. Any contradictory complete number pair vetoes it.
        for raster,scale,media,dx,dy in ((image,6,False,2,1),(pop,5,True,2,2),(pop,5,True,4,3)):
            box=corrected_box(page,[b[0]-dx,b[1]-dy,b[2]+dx,b[3]+dy],scale,media=media,size=raster.size)
            patch=optical.words(api,handle,raster.crop(box),scale,7)
            candidates.append(dict(renderer='poppler' if media else 'pdfium',scale=scale,
                                   box=box,pixels=patch['pixels'],**grade(patch['words'])))
        accepted=agree(candidates)
        if row['score'] is not None:
            require(int(v.split()[1])==row['score'])
            require(all(not q['recognized'] or q['recognized'][0]==row['score'] for q in candidates))
        else:
            require(not v.split()[1].isnumeric())
            printed=re.search(r'\(\s*([+-]\d)',v)
            if accepted and printed:
                require(int(printed[1])==(accepted-10)//2)
        value=row['score'] if row['score'] is not None else accepted
        out.append(dict(ability=row['ability'],value=value,overlay=row['score'] is None,
                        confirmed=accepted is not None,evidence=ref,images=candidates))
    return out

def verify_images(page,txt,projection,unit,items,image,pop):
    for feature in items:
        e=feature['evidence']
        text_at(unit,e)
        indices=projection(e['start'],e['end'])
        require(indices)
        boxes=L.boxes(page,txt,indices)
        require(boxes)
        captures=[]
        for box in boxes:
            both=[]
            for frame,scale,media in ((image,6,False),(pop,5,True)):
                bounds=corrected_box(page,box,scale,media=media,size=frame.size)
                crop=frame.crop(bounds)
                low,high=crop.getextrema()
                require(high-low>=10)
                both.append(dict(box=bounds,pixels=pin(crop.tobytes())))
            captures.append(both)
        feature['lines']=captures

def parse(p,unit,scores):
    body=text_at(unit,p['evidence'])
    require(body.count('Armor Class')==body.count('Senses')==1)
    header=body[:body.index('Senses')]
    offset=p['evidence']['start']
    values={x['ability']:x['value'] for x in scores}
    require(len(values)==6)
    items=[]
    holds=[]
    def add(family,m,reason=None,**fields):
        evidence=r.proof(unit,m.start()+offset,m.end()+offset)
        if reason:
            holds.append(dict(kind=family,reason=reason,evidence=evidence))
        else:
            items.append(dict(kind=family,evidence=evidence,**fields))
    def unique(pattern):
        matches=list(pattern.finditer(body))
        require(len(matches)<=1)
        return matches[0] if matches else None
    m=unique(RATING)
    band=None
    if m:
        band=1 if '/' in m[1] else int(m[1])
        require(1<=band<=20)
        add('rating',m,band=band)
    pb=2+(band-1)//4 if band else None
    seen=set()
    for m in BONUS.finditer(header):
        skill=m[1] in NAMES
        kind='skill' if skill else 'save'
        label=m[1] if skill else SAVES[m[1]]
        ability=NAMES[m[1]] if skill else label
        require(label not in seen and ('Skills' if skill else 'Saving Throws') in header[:m.start()])
        seen.add(label)
        if not m[3].isnumeric():
            add(kind,m,'digit')
        elif not pb or not values[ability]:
            add(kind,m,'basis')
        else:
            bonus=int(m[2]+m[3])
            delta=bonus-(values[ability]-10)//2
            if delta!=pb and not (skill and delta==2*pb):
                add(kind,m,'proficiency')
            else:
                add(kind,m,ability=ability,name=label,total=bonus,multiple=delta//pb)
    for m in MODES.finditer(header):
        add('speed',m,mode=m[1],feet=int(m[2]))
    m=unique(WARD)
    if m:
        denied=m[1].split(', ')
        if set(denied)<=CONDITIONS and len(denied)==len(set(denied)):
            add('ward',m,conditions=sorted(denied))
        else:add('ward',m,'syntax')
    elif 'Condition Immunities' in body:
        add('ward',re.search('Condition Immunities',body),'syntax')
    m=unique(VISION)
    if m:
        require(p['passive'] and int(m[3])==p['passive']['value'])
        add('sense',m,sense=m[1],feet=int(m[2]))
    elif re.search(r'\b(?:darkvision|blindsight|tremorsense|truesight)\b',body):
        add('sense',re.search(r'\b(?:darkvision|blindsight|tremorsense|truesight)\b',body),'qualified')
    m=unique(KEEN)
    if m:add('keen',m,senses=sorted(set(re.findall('sight|hearing|smell',m[1]))))
    m=unique(STILL)
    if m:add('still',m)
    elif 'False Appearance.' in body:add('still',re.search(r'False Appearance\.',body),'syntax')
    m=unique(SPELL)
    casting=None
    if m:
        ability=m[1][:3].lower()
        if pb and values[ability] and int(m[2])==8+pb+(values[ability]-10)//2:
            casting=m
            add('threshold',m,dc=int(m[2]),ability=ability)
        else:add('threshold',m,'basis')
    previous=0
    for m in SLOTS.finditer(body):
        level,count=int(m[1]),int(m[3])
        if not casting or m.start()<casting.end() or m[2]!={1:'st',2:'nd',3:'rd'}.get(level,'th') or (
                m[4]=='slot')!=(count==1) or level<=previous:
            add('slot',m,'syntax')
        else:add('slot',m,level=level,count=count)
        previous=level
    return items,holds

def build():
    src=r.sources()
    units,layout,path=L.inputs()
    regions,routing,meta=r.context(src)
    require(units==regions)
    cast=A.trusted('roster-v2',ROSTER)
    require(cast==r.profiles(src,units,routing,meta))
    reads=optical.readings(units,layout)
    groups=defaultdict(list)
    for p in cast['profiles']:groups[p['unit']].append(p)
    profiles=[]
    api,h=optical.engine()
    try:
        with L.pdf.PdfDocument(path) as doc:
            for k,rows in groups.items():
                unit=units[k]
                page=doc[unit['pdf']-1]
                txt=page.get_textpage()
                try:
                    frame=reads[k]['layers'][0]
                    require(frame['pixels']==optical.fingerprint(optical.raster(page,3)))
                    bound=txt.get_text_bounded()
                    require(pin(bound.encode())==meta[k]['comparison'])
                    chars=''.join(chr(L.raw.FPDFText_GetUnicode(txt,i)) for i in range(txt.count_chars()))
                    projection=L.correspondence(unit['text'],bound,chars,meta[k]['disagreements'])
                    image=optical.raster(page,6)
                    pop=optical.poppler(path,unit['pdf'],5)
                    try:
                        for p in rows:
                            scores=scores_from_pixels(p,unit,projection,page,txt,frame,api,h,image,pop)
                            items,holds=parse(p,unit,scores)
                            verify_images(page,txt,projection,unit,items+holds,image,pop)
                            profiles.append(dict(owner=p['id'],category=p['category'],source=r.seal(p),
                                                 unit=k,scores=scores,features=items,holds=holds))
                    finally:
                        image.close()
                        pop.close()
                finally:
                    txt.close()
                    page.close()
    finally:api.TessBaseAPIDelete(h)
    return dict(format=1,authority='rehearsal-only',permissions=[],parent=ROSTER,
                readings=optical.INVENTORY,profiles=profiles)

def summary(doc):
    profiles=doc['profiles']
    scores=[s for p in profiles for s in p['scores']]
    items=[f for p in profiles for f in p['features']]
    holds=[f for p in profiles for f in p['holds']]
    return dict(definitions=len(profiles),priorScores=sum(not x['overlay'] for x in scores),
                confirmedControls=sum(x['confirmed'] and not x['overlay'] for x in scores),
                recoveredInSupplement=sum(x['confirmed'] and x['overlay'] for x in scores),
                completeScores=sum(all(x['value'] for x in p['scores']) for p in profiles),
                accepted=dict(Counter(x['kind'] for x in items)),held=dict(Counter(x['kind'] for x in holds)),
                comparedLines=sum(len(x['lines']) for x in items+holds),permissions=0)

if __name__=='__main__':
    try:
        result=build()
        print(summary(result))
        print(optical.seal(g.WORK,PARENT,result))
    except Exception:
        raise SystemExit('Profile comparison failed.')
