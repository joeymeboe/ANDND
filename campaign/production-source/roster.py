"""Restricted occurrence census. A lexical match cannot create a game entity."""
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
import re

import pypdfium2 as pdf

import guide as g

REVIEW='9fccbb572e1ea24514283ae022b33856f65e037c0b8737695ef24207156df2fb'
require=g.require
WORD=r"[A-Z][a-z]{1,}(?:[-'’][A-Z]?[a-z]+)?"
NAMES={
    'multi':re.compile(r"(?<![\w-])"+WORD+r"(?: (?:(?:of|the|von|van|de) )?"+WORD+r"){1,3}(?![\w-])"),
    'introduced':re.compile(r"\b(?:named|called|known as|name is) ("+WORD+r"(?: "+WORD+r"){0,2})\b"),
    'speaker':re.compile(r"(?<![\w-])("+WORD+r"(?: "+WORD+r"){0,2}) (?=says|asks|tells|knows|attacks|offers|agrees|refuses|believes|speaks|leads|wants|appears|wears|orders|warns|gives)\b"),
}
REFERENCES={
    'definition':re.compile(r"\bArmor Class [\dl][^!?]{0,65}?Hit Points [\dl]",re.I),
    'stats':re.compile(r"\b(?:stat block[s]?|statistics|game statistics|stats for|use the stats)\b",re.I),
    'external':re.compile(r"\bMonster Manual\b",re.I),
    'role':re.compile(r"\b(?:NPCs?|nonplayer characters?|non-player characters?)\b",re.I),
}
SOURCE='review-only'


def fold(text):
    # Keep every original offset. No conflation of spellings or OCR repairs.
    return text.translate(str.maketrans("ABCDEFGHIJKLMNOPQRSTUVWXYZ’","abcdefghijklmnopqrstuvwxyz'"))


def surfaces(entries):
    seen=set()
    aliases=defaultdict(list)
    for row in entries:
        require(row['id'] not in seen and row['classOf'] in ('template','individual'))
        seen.add(row['id'])
        local=set()
        for field,names in [('title',[row['title']]),('plural',row['plural']),('short',row['ambiguous'])]:
            for name in names:
                require(type(name) is str and 2<=len(name)<=96 and name.strip()==name and name.isascii())
                key=fold(name)
                require(key not in local and '  ' not in key)
                local.add(key)
                aliases[key].append((row['id'],field))
    return aliases


def expression(key):
    return re.compile(r'(?<![\w-])'+re.escape(key)+r'(?![\w-])')


def candidates(text,layers,aliases):
    source=fold(text)
    secondary=fold(' '.join(layers.split()))
    all_hits=[]
    for key,roles in aliases.items():
        regex=expression(key)
        spans=list(regex.finditer(source))
        if not spans:
            continue
        repeated=len(list(regex.finditer(secondary)))==len(spans)
        for m in spans:
            all_hits.append((m.start(),m.end(),roles,repeated))
    hits=[]
    for start,end,roles,secondary_ok in sorted(all_hits):
        if len(roles)>1:
            reason='collision'
        elif any(a<end and start<b and b-a>=end-start and (a,b)!=(start,end) for a,b,_,_ in all_hits):
            reason='nested'
        elif roles[0][1]=='short':
            reason='short'
        elif source[end:end+2]=="'s":
            reason='possessive'
        elif not secondary_ok:
            reason='layer'
        else:
            reason='title' if roles[0][1]=='title' else 'plural'
        hits.append(dict(start=start,end=end,pattern=reason,
                         candidates=sorted(x[0] for x in roles),second=secondary_ok))
    return hits


def names(text):
    results=defaultdict(set)
    for method,regex in NAMES.items():
        for m in regex.finditer(text):
            left,right=m.span(1 if m.lastindex else 0)
            results[(left,right)].add(method)
    return results


def title(page,record):
    x,_,_,y=record['point']
    width,height=page.get_size()
    require(0<x<width and 0<y<height)
    rect=(max(0,x-3),y+4,max(0,width-x-230),max(0,height-y-53))
    pixels=page.render(scale=1.55,crop=rect)
    try:
        require(sha256(pixels.to_pil().convert('L').tobytes()).hexdigest()==record['visual'])
    finally:
        pixels.close()


def prepare(data):
    approved=data['profiles']
    path=g.WORK/'roster-review.json'
    g.src.ensure_private(path)
    require(g.digest(path)==REVIEW)
    reviewed=g.read(path)
    require(reviewed['format']==1 and reviewed['profiles']==approved['revision'])
    entries=reviewed['entries']
    aliases=surfaces(entries)
    roster={p['id']:p for p in entries}
    require(len(roster)==18 and set(roster)=={p['id'] for p in approved['profiles']})
    units=data['citations']['units']
    available={u['unit']:u for u in data['layout']['units']}
    require(set(available)=={id for id,p in units.items() if p['status']=='review-only'})
    headers=defaultdict(list)
    for p in approved['profiles']:
        e=roster[p['id']]
        require(e['unit'] in available and e['source']==p['source']['hash']==units[e['unit']]['pin'])
        require(p['source']['pdf']==units[e['unit']]['pdf'] and p['scope']=='isolated-trait-only')
        headers[e['unit']].append(e)
    locator=Path(g.read(g.SOURCE/'manifest.json')['sources'][0]['locator'])
    require(g.digest(locator)==data['layout']['source'])
    review=pdf.PdfDocument(locator)
    appearances=[]
    unresolved=defaultdict(list)
    refs=[]
    try:
        for k in sorted(available):
            u=units[k]
            text=u['text']
            page=review[u['pdf']-1]
            try:
                for heading in headers.get(k,[]):
                    title(page,heading)
                tp=page.get_textpage()
                try:
                    raw=tp.get_text_bounded()
                    require(sha256(raw.encode()).hexdigest()==available[k]['comparison'])
                finally:
                    tp.close()
            finally:
                page.close()
            related=candidates(text,raw,aliases)
            for m in related:
                ids=m['candidates']
                origin=roster[ids[0]]['unit'] if len(ids)==1 else None
                linked=origin is not None and m['pattern'] in ('title','plural')
                appearances.append(dict(**m,unit=k,source=u['pin'],owner=u['section'],
                        evidence=origin if linked else None,authority=SOURCE))
            for (start,end),kind in names(text).items():
                if any(start<m['end'] and end>m['start'] for m in related):
                    continue
                label=fold(text[start:end])
                unresolved[label].append(dict(unit=k,start=start,end=end,method=sorted(kind)))
            for kind,regex in REFERENCES.items():
                for m in regex.finditer(text):
                    refs.append(dict(unit=k,start=m.start(),end=m.end(),method=kind,authority=SOURCE))
    finally:
        review.close()
    # Repetition helps prioritize review. A common label is not a shared identity.
    suggestions=[dict(label=label,occurrences=occ,authority=SOURCE)
                 for label,occ in sorted(unresolved.items()) if
                 len({r['unit'] for r in occ})>=2 or any(set(r['method'])!={'multi'} for r in occ)]
    require(all(any(m['candidates']==[e['id']] and m['pattern']=='title' for m in appearances)
                for e in entries))
    result=dict(format=1,authority=SOURCE,sourceRevision=data['citations']['revision'],
                profiles=approved['revision'],headings=REVIEW,checked=sorted(available),
                appearances=appearances,unassigned=suggestions,references=refs)
    result['revision']=g.checksum(result)
    return result
