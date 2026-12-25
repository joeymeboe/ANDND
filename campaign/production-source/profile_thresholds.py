"""Private, non-executable arithmetic audit of held profile thresholds.

Retain no glyphs, pages, names or unreviewed rules in a projection. Only a
fixed local inventory can be rehearsed. Never merge these results into a role.
"""
from collections import Counter, defaultdict
from hashlib import sha256
import re
import atlas as A
import atlas_views as V
from atlas import g, require, L
from visual_review import compare

ROSTER='c763de72a8cbd84ba88fb50f2889a1467cd784df364b852e35cd6dda3b027357'
ATTRIBUTE=re.compile(r'\bability is (Intelligence|Wisdom|Charisma) \(spell save $')
RATING=re.compile(r'\bChallenge (1/[248]|[1-9]\d?) \([0-9, ]+ XP\)')
BONUS=re.compile(r', \+([1-9]\d?) to hit with spell attacks\b')

def text_at(unit,span):
    left,right=span['start'],span['end']
    require(unit['status']=='review-only' and unit['approval']=='withheld')
    require(0<=left<right<=len(unit['text']) and unit['pin']==span['pin'])
    value=unit['text'][left:right]
    require(sha256(value.encode()).hexdigest()==span['digest'])
    return value

def locate(unit,cue,row,roster):
    """Containment alone does not establish an ability, an owner or a DC."""
    left,right=row['offset'],row['end']
    require(cue['state']=='withheld' and not cue['options'] and cue['family']==row['family']=='profile')
    require(cue['unit']==unit['id'] and row['mode']=='withheld' and row['reference'] is None)
    require(cue['offset']==left and cue['dc']==row['dc'] and cue['evidence']==g.checksum(row))
    require(row['indices'] and unit['text'][left:right]=='DC '+str(cue['dc']))
    spans={'dc':(left,right)}
    eligible=[p for p in roster if p['unit']==cue['unit'] and p['evidence']['start']<=left
              and right<=p['evidence']['end']]
    if len(eligible)!=1:
        return 'owner',spans
    profile=eligible[0]
    start=profile['evidence']['start']
    body=text_at(unit,profile['evidence'])
    require(body.count('Armor Class')==1)
    head=body[:left-start]
    ability=ATTRIBUTE.search(head)
    if not ability:
        return 'attribute',spans
    # Require the exact adjacent ability clause in one and only one block.
    require(len(list(re.finditer(r'\bability is (Intelligence|Wisdom|Charisma) \(spell save DC ',body)))==1)
    ratings=list(RATING.finditer(body))
    require(len(ratings)==1 and ratings[0].end()<=len(head))
    rating=ratings[0][1]
    rank=1 if '/' in rating else int(rating)
    require(1<=rank<=30)
    ability_key=ability[1][:3].lower()
    score,=[x for x in profile['scores'] if x['ability']==ability_key]
    entry=score['evidence']
    data=text_at(unit,entry)
    require(start<=entry['start']<entry['end']<=left and data.split()[0].lower()==ability_key)
    require(data.split()[1].isdecimal() and int(data.split()[1])==score['score'])
    require(score['modifier']==(score['score']-10)//2)
    printed=re.match(r'[^()]+\(\s*([+-]\d+)',data)
    require(bool(printed)==score['printed'])
    if printed:
        require(int(printed[1])==score['modifier'])
    # The printed DC must agree independently. Never derive the ability,
    # a score, or a proficiency rank from a desired result.
    expected=score['modifier']+2+(rank-1)//4
    require(expected+8==cue['dc'])
    bonus=BONUS.match(body,right-start)
    if bonus:
        require(int(bonus[1])==expected)
    spans.update(score=(entry['start'],entry['end']),
                 rank=(start+ratings[0].start(),start+ratings[0].end()),
                 phrase=(start+ability.start(),start+bonus.end() if bonus else right))
    return dict(owner=profile['id'],score=score['score'],printed=bool(printed),
                rank=rank,
                expected=expected,dc=cue['dc'],explicit=bool(bonus)),spans

def corroborate(path,unit,layout,requests,page):
    txt=page.get_textpage()
    try:
        bounded=txt.get_text_bounded()
        glyphs=''.join(chr(L.raw.FPDFText_GetUnicode(txt,i)) for i in range(txt.count_chars()))
        require(A.pin(bounded)==layout['comparison'] and layout['source']==unit['pin'])
        projection=L.correspondence(unit['text'],bounded,glyphs,layout['disagreements'])
        lines=[]
        for spans,row in requests:
            for category,(start,end) in spans.items():
                indices=projection(start,end)
                require(indices and (category!='dc' or indices==row['indices']))
                token=''.join(glyphs[i] for i in indices)
                require(L.clean(unit['text'][start:end])[0]==L.clean(token)[0])
                boxes=L.boxes(page,txt,indices)
                require(boxes)
                lines.extend(boxes)
        checks=compare(page,path,unit['pdf'],lines,plumber=False)
        require(len(checks)==len(lines) and all(q['supported'] for q in checks))
        return len(lines)
    finally:
        txt.close()

def audit():
    rules=V.accept('rule',V.project('rule'))
    encounter=A.accept('encounter',A.project('encounter'))
    claims=A.trusted('atlas-claims',V.CLAIMS)
    tables=A.trusted('atlas-tables',V.TABLES)
    geo=A.trusted('atlas-positions',V.POSITIONS)
    private=A.trusted('roster-v2',ROSTER)
    require(private['authority']=='rehearsal-only')
    units,layout,path=L.inputs()
    require(all(r['revision']==layout['revision'] and not r['permissions']
                and r['authority']=='authoring-only' for r in (rules,encounter,claims,tables,geo)))
    profiles=private['profiles']
    official={p['id']:p for p in A.get('profiles')['profiles']}
    require({p['id'] for p in profiles}==set(official)==set(encounter['profiles']))
    for p in profiles:
        base=encounter['profiles'][p['id']]
        require(base['unit']==p['unit'] and base['use']=='profile-review'
                and base['profile']==g.checksum(official[p['id']]))
        require(official[p['id']]['source']['offset']==p['evidence']['start'])
    issues={(i['unit'],i['reference']) for i in rules['issues'] if i['reason']=='unknown-threshold'}
    entries={(p['unit'],e['offset']):e for p in tables['sections'] for e in p['difficulties']
             if e['family']=='profile'}
    pages={r['unit']:r for r in layout['units']}
    tasks=defaultdict(list)
    rows=[]
    misses=Counter()
    held=0
    for q in claims['extras']:
        if q['family']!='profile':continue
        k=q['unit']
        require((k,q['id']) in issues and q['id'] not in rules['extras'])
        require(all(x['kind']!='additional' or x['offset']!=q['offset']
                    for x in geo['pages'].get(k,{}).get('spans',[])))
        item=entries.pop((k,q['offset']))
        result,spans=locate(units[k],q,item,profiles)
        if isinstance(result,str):misses[result]+=1
        else:rows.append(result)
        tasks[k].append((spans,item))
        held+=1
    require(held==10 and not entries and len(rows)==len({r['owner'] for r in rows}))
    counts=0
    with L.pdf.PdfDocument(path) as document:
        for key,requests in tasks.items():
            unit=units[key]
            page=document[unit['pdf']-1]
            try:
                counts+=corroborate(path,unit,pages[key],requests,page)
            finally:
                page.close()
    # The public-facing API returns only aggregate arithmetic and hold counts.
    return dict(held=held,outsideProfile=misses['owner'],missingAbility=misses['attribute'],
                linked=len(rows),printedModifiers=sum(r['printed'] for r in rows),
                recomputedModifiers=sum(not r['printed'] for r in rows),
                explicitBonuses=sum(r['explicit'] for r in rows),
                sourcePages=len(tasks),verifiedLines=counts,roleChanges=0,runtimeGrants=0)
