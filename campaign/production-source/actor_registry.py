"""Private, page-bound actor review. Mentions and appearances are different."""
from collections import defaultdict,Counter
from hashlib import sha256
import re

import atlas_ocr as o
import roster_v2 as r
import roster
from atlas_ocr import g,L,require
from visual_review import corrected_box

REPORT='actor-sites-v1.json'
REFERENCES='d7c97d6db06055effc10db8fd443d842f03e2f246b7a371081d7f8d3d4399fd8'
# Generic review vocabulary. These words have other senses. Keep individual
# occurrences separate, including between a role and a similarly named person.
ROLE_LIST=(
    'abbot acolyte adept ally animal apparition apprentice artisan attendant bandit barbarian '
    'bard beast captain child citizen cleric commoner cook craftsman creature cultist dog druid '
    'elder expert familiar farmer fiend friend ghost gladiator gravedigger groundskeeper guard '
    'guest guide healer heir hermit host hunter innkeeper knight laborer leader mage maid '
    'merchant minister monster musician noble official outlaw owner passenger patron peasant '
    'performer priest priestess prisoner rat refugee relative resident revenant rogue sailor '
    'scholar scout sentry servant shapechanger shopkeeper slave soldier speaker spirit spy '
    'steward stranger tailor thief thug traveler traveller veteran villager wanderer watchman '
    'witch wizard wolf worker'
).split()
IRREGULAR={'child':'children','spy':'spies','sentry':'sentries','craftsman':'craftsmen','watchman':'watchmen',
           'wolf':'wolves','thief':'thieves','witch':'witches','priestess':'priestesses','ally':'allies',
           'familiar':'familiars'}
FORMS={f:k for k in sorted(set(ROLE_LIST)) for f in (k,IRREGULAR.get(k,k+'s'))}
ROLES=re.compile(r"(?<![\w-])(?:"+'|'.join(sorted(FORMS))+r")(?![\w-])",re.I|re.ASCII)
SPEECH=r'(?:says?|say|tells?|asks?|offers?|refuses?|agrees?|speaks?|warns?|answers?|explains?|responds?|replies|orders?|shouts?|promises?|begs?|reveals?|claims?|greets?|reports?|requests?)'
BEHAVIOR=r'(?:arrives?|leaves?|lives?|waits?|stands?|sits?|returns?|appears?|wears?|carries|cooks?|sleeps?|believes?|wants?|knows?|gives?|attacks?|leads?|travels?|accompanies|flees?|follows?|hides?|works?|tends?|visits?)'
DIRECT=re.compile(r' (?P<speech>'+SPEECH+r')\b| (?P<action>'+BEHAVIOR+r')\b')
SINGLE=re.compile(r'(?<![\w-])('+roster.WORD+r')(?= (?:'+SPEECH+'|'+BEHAVIOR+r')\b)')
NON_NAMES=set('He She They It You We Who This That Each Someone Everyone One Anyone No Then If When'.lower().split())
FORMULA=re.compile(r"(?:\b(?:use|uses|using|has|have) (?:the )?(?:game )?(?:statistics|stats|stat blocks?) (?:of|for) |\b(?:named|called|known as) |\b(?:as|is|are) (?:an? |the )?)$")
CONDITIONAL=re.compile(r'\b(?:if|unless|until|whenever|otherwise|while|might|can|may|could|would|should)\b',re.I)
COUNTED=re.compile(r'\b(?:[1-9]\d?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a|an|several|many|some|any|each) $',re.I)
# An opaque spelling key groups review work. It never becomes a canonical
# identity, a party identifier, an actor grant or evidence of co-location.
def key(prefix,value):
    return prefix+'-'+sha256(('andnd.actor-sites.1\0'+value).encode()).hexdigest()[:24]

def normalized(s):
    return ''.join(c for c in s.lower() if c.isalnum())

def headers(text,items):
    # Header indices in the register are line numbers, not character offsets.
    # Only mark a span on a unique literal match.
    out=[]
    for _,caption in items:
        if text.count(caption)==1:
            left=text.index(caption)
            out.append((left,left+len(caption)))
    return out

def semantics(text,a,b,headings):
    if any(first<=a and b<=last for first,last in headings):
        return 'heading'
    before=text[max(0,a-160):a]
    clause=re.split('[.!?;]',before)[-1]
    if text[b:b+2] in ("'s","’s"):
        return 'possessive'
    m=DIRECT.match(text,b)
    if m:
        return ('conditional-' if CONDITIONAL.search(clause) else 'direct-')+m.lastgroup
    if FORMULA.search(clause):return 'description'
    if COUNTED.search(clause):return 'quantity'
    return 'other'

def spans(src,units):
    queue=defaultdict(lambda:defaultdict(list))
    def put(k,left,right,kind,link):
        require(k in units and 0<=left<right<=len(units[k]['text']))
        hits=queue[k][left,right]
        require(all(hit['kind']!=kind for hit in hits))
        hits.append(dict(kind=kind,binding=link))
    census=src['roster']
    for ordinal,item in enumerate(census['appearances']):
        require(item['authority']=='review-only' and item['source']==units[item['unit']]['pin'])
        put(item['unit'],item['start'],item['end'],'profile',dict(
            mention=f'm{ordinal:04d}',prior=item['pattern'],evidence=r.seal(item)))
    for row in census['unassigned']:
        require(row['authority']=='review-only')
        for z in row['occurrences']:
            k,a,b=z['unit'],z['start'],z['end']
            require(roster.fold(units[k]['text'][a:b])==row['label'])
            put(k,a,b,'prior',dict(patterns=z['method'],evidence=r.seal(z)))
    for ref in census['references']:
        put(ref['unit'],ref['start'],ref['end'],'reference',dict(prior=ref['method'],evidence=r.seal(ref)))
    for k,unit in units.items():
        for m in ROLES.finditer(unit['text']):
            label=m[0].lower()
            put(k,*m.span(),'role',dict(group=key('role',FORMS[label]),plural=label!=FORMS[label]))
        for m in SINGLE.finditer(unit['text']):
            if m[1].lower() not in NON_NAMES:
                put(k,*m.span(1),'subject',{})
    return queue

def visual_link(page,txt,project,frame,unit,left,right):
    indices=project(left,right)
    if not indices:return dict(status='source-gap')
    boxes=L.boxes(page,txt,indices)
    if not boxes:return dict(status='glyph-gap')
    words=frame['words']
    found=[]
    for b in boxes:
        x,y,rgt,bottom=corrected_box(page,b,frame['scale'],size=frame['size'])
        row=[i for i,(a,t,c,d,*_) in enumerate(words)
             if x-2<=(a+c)/2<=rgt+2 and y-1<=(t+d)/2<=bottom+1]
        found.extend(sorted(row,key=lambda i:words[i][0]))
    token=normalized(unit['text'][left:right])
    exact=token and token==normalized(' '.join(words[i][5] for i in found))
    status='uncertain'
    if found and len(set(found))==len(found) and exact:
        status='supported' if min(words[i][4] for i in found)>=60 else 'low-confidence'
    return dict(status=status,words=found,indices=indices)

def declarations(src,units):
    file=g.SOURCE/'references.tsv'
    require(g.digest(file)==REFERENCES)
    entries=g.table(file)
    lookup={z['id']:z for z in entries}
    require(len(entries)==len(lookup))
    review=[]
    for e in entries:
        if e['kind'] not in ('npc','faction','encounter'):continue
        pages=e['units'].split()
        require(pages and all(k in units for k in pages))
        peers={}
        for side,reverse in [('refers_to','used_by'),('used_by','refers_to')]:
            peers[side]=[]
            for i in e[side].split():
                peer=lookup[i]
                require(e['id'] in peer[reverse].split())
                peers[side].append(dict(key=key('entry',i),record=r.seal(peer)))
        review.append(dict(id=key('entry',e['id']),kind=e['kind'],record=r.seal(e),
                           pages=[dict(unit=k,pin=units[k]['pin']) for k in pages],peers=peers))
    intro=[]
    for p in src['intro']['places']:
        for field in ('people','roles','encounters'):
            for occupant in p[field]:
                q=p['source']
                k,=[name for name,z in units.items() if z['pdf']==q['pdf']]
                require(q['hash']==units[k]['pin'] and units[k]['text'].startswith(q['cue'],q['offset']))
                intro.append(dict(kind=field,binding=r.seal(occupant),origin=r.seal(p),unit=k,
                              proof=r.proof(units[k],q['offset'],q['offset']+len(q['cue']))))
    return review,intro

def compile_manifest():
    src=r.sources()
    units,layout,path=L.inputs()
    scope,owners,meta=r.context(src)
    require(scope==units)
    sightings=spans(src,units)
    reading=o.readings(units,layout)
    roster_data=r.profiles(src,units,owners,meta)
    mentions={z['id']:z for z in roster_data['mentions']}
    groups=defaultdict(list)
    review,intro=declarations(src,units)
    controls=defaultdict(list)
    for entry in review:
        for page in entry['pages']:
            controls[page['unit']].append(entry['id'])
    with L.pdf.PdfDocument(path) as doc:
        for k in sorted(units):
            unit=units[k]
            heading=headers(unit['text'],unit['headings'])
            frame=reading[k]['layers'][0]
            page=doc[unit['pdf']-1]
            txt=page.get_textpage()
            try:
                bounded=txt.get_text_bounded()
                require(sha256(bounded.encode()).hexdigest()==meta[k]['comparison'])
                glyphs=''.join(chr(L.raw.FPDFText_GetUnicode(txt,i)) for i in range(txt.count_chars()))
                project=L.correspondence(unit['text'],bounded,glyphs,meta[k]['disagreements'])
                rows=[]
                for (a,b),signals in sorted(sightings[k].items()):
                    proof=r.proof(unit,a,b)
                    image=visual_link(page,txt,project,frame,unit,a,b)
                    context=semantics(unit['text'],a,b,heading)
                    candidate=None
                    for signal in signals:
                        if signal['kind']=='profile':
                            before=mentions[signal['binding']['mention']]
                            require(before['reference']==signal['binding']['evidence'])
                            # A single known name in a speech clause on a page
                            # does not establish that this is the same individual.
                            if before['identity'] and image['status']=='supported':
                                candidate=before['identity']
                    rows.append(dict(id=key('site',k+'/'+str(a)+'/'+str(b)),spelling=key('surface',roster.fold(unit['text'][a:b])),
                        evidence=proof,signals=signals,context=context,visual=image,lexical=candidate))
                groups[owners[k]].append(dict(unit=k,pin=unit['pin'],references=controls[k],sites=rows))
            finally:
                txt.close()
                page.close()
    return dict(format=1,authority='authoring-only',permissions=[],basis=r.BASIS,reading=o.INVENTORY,
                register=REFERENCES,groups=dict(groups),inventory=review,intro=intro)

def summary(manifest):
    pages=[p for group in manifest['groups'].values() for p in group]
    sites=[x for p in pages for x in p['sites']]
    evidence=[(site,s) for site in sites for s in site['signals']]
    references=manifest['inventory']
    profile=[z for z in sites if z['lexical']]
    return dict(pages=len(pages),groups=len(manifest['groups']),sites=len(sites),
        category=dict(Counter(s['kind'] for _,s in evidence)),contexts=dict(Counter(z['context'] for z in sites)),
        images=dict(Counter(z['visual']['status'] for z in sites)),
        newSites=sum(not any(s['kind'] in ('profile','prior','reference') for s in z['signals']) for z in sites),
        profileMatches=len(profile),profileSubjects=sum(x['context'].startswith('direct-') for x in profile),
        profileOwners=len({x['lexical'] for x in profile}),introSites=len(manifest['intro']),
        indexed=dict(Counter(z['kind'] for z in references)),sourceLinks=sum(len(z['pages']) for z in references),
        checkedLinks=sum(len(side) for z in references for side in z['peers'].values()),admissions=0)

if __name__=='__main__':
    try:
        data=compile_manifest()
        print(summary(data))
        print(o.seal(g.WORK,REPORT,data))
    except Exception:
        raise SystemExit('Actor inventory unavailable.')
