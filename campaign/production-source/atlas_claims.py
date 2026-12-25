"""Private second pass on rule syntax, dependencies and conditional evidence."""
from collections import defaultdict
import re
from atlas import get, trusted, g, L, require, pin, ATLAS, IMAGES

TABLES='36ac8b545a07c0c1bc7d9dc5774df71a05f866cdf20ffe8e12f7ba669f1f9924'
REGISTER='39004bedac85af3ea88b0e0b0e25c985d99eb1a2720cf80dd34a9d5502925e93'
ABILITY=g.src.ABILITIES
def word(x): return L.clean(x)[0]
def patterns():
    # Whitelist only 2014 forms, including an explicitly enumerated choice.
    for code,name in ABILITY.items():
        a=word(name)
        yield a+'savingthrow',[dict(kind='save',ability=code)]
        yield a+'check',[dict(kind='ability',ability=code)]
        for skill in g.batches.SKILLS.get(code,[]):
            yield a+word(skill)+'check',[dict(kind='skill',ability=code,skill=skill)]

def variations(text):
    for form,options in patterns():
        if text.startswith(form):return form,options
    skills={word(value):(code,value) for code in ABILITY for value in g.batches.SKILLS.get(code,[])}
    first=next((code for code,v in ABILITY.items() if text.startswith(word(v))),None)
    if not first:return '',[]
    i=len(ABILITY[first]); ab=first
    rows=[]
    for _ in range(4):
        if rows and text.startswith('or',i):
            i+=2
            named=next((code for code,v in ABILITY.items() if text.startswith(word(v),i)),None)
            if named:
                ab=named
                i+=len(ABILITY[ab])
        choices=[name for name,(code,_) in skills.items() if code==ab and text.startswith(name,i)]
        if len(choices)!=1:break
        skill,=choices
        i+=len(skill)
        rows.append(dict(kind='skill',ability=ab,skill=skills[skill][1]))
        if text.startswith('check',i) and len(rows)>1 and 'or' in text[:i]:
            return text[:i+5],rows
    return '',[]

def dependencies(s,u,sections,keys,units,targets):
    content=u['text'][s['offset']:s['end']]
    parts=content.split()
    name=parts[-1].upper()
    kind=parts[0].lower()
    if kind=='see':
        possibilities=keys.get(name,[])
        candidate=possibilities[0] if len(possibilities)==1 else None
        if candidate is None:return None,'ambiguous-anchor'
        identity=candidate['kind']+'/'+candidate['id']
        if candidate['kind'] not in ('overland','location') or identity not in targets:
            return None,'kind'
        if candidate['unit'] not in units:return None,'outside'
        return identity,None
    require(kind in ('appendix','chapter'))
    if (kind=='chapter')!=name.isnumeric():return None,'kind'
    n=sections.get(name)
    if n is None:return None,'unresolved'
    endpoint=f'u.pdf{n:03}'
    if endpoint not in units:return None,'outside'
    identity=kind+'/'+name
    if identity not in targets:targets[identity]=dict(unit=endpoint,kind=kind)
    require(targets[identity]['unit']==endpoint)
    return identity,None

def referenced(atlas,units,media):
    source=trusted('atlas',ATLAS)
    require(atlas==source)
    lookup={r['unit']:r for r in media['records'] if r['marker']}
    linked={k:dict(kind=x['kind'],unit=x['unit']) for k,x in source['targets'].items()}
    require(g.digest(g.STAGE/'register.json')==REGISTER)
    sec={v['section'].split(' · ')[0]:v['first'] for v in g.read(g.STAGE/'register.json')['sections'].values()}
    keys=defaultdict(list)
    for a in get('anchors')['keys']:
        if a['unit'] in units:keys[a['id'].upper()].append(a)
    by=defaultdict(list)
    for r in atlas['rules']:by[r['unit']].append(r)
    items=[];arrivals=defaultdict(list)
    for page in get('locators')['pages']:
        k=page['unit'];u=units[k];src=u['text']
        for s in page['spots']:
            if s['kind']=='check':continue
            offset=s['offset'];end=s['end']
            citation=g.checksum(s)
            if s['status']!='located':
                extra,=[t for t in lookup[k]['marker'] if t['offset']==offset]
                citation=g.checksum(extra)
                held=extra['state']=='withheld'
            else:held=False
            # This is a locator for the complete sentence, never an implied
            # rule. Punctuation in a table or heading still needs author review.
            left=max(src.rfind(c,0,offset) for c in ('. ','? ','! '))
            left=0 if left<0 else left+2
            b=re.search(r'[.!?](?: |$)',src[end:])
            right=end+b.start()+1 if b else len(src)
            identity=f'm{len(items):04d}'
            ctx=dict(id=identity,unit=k,offset=offset,end=end,span=[left,right],
                     evidence=citation,sentence=pin(src[left:right]),kind=s['kind'],location=not held)
            if s['kind']=='dependency':
                target,reason=dependencies(s,u,sec,keys,units,linked) if not held else (None,'image')
                if target is not None:
                    arrivals[target].append(identity)
                ctx.update(target=target,reason=reason)
            else:
                # Candidate links are kept separate from direct, reviewed predicates.
                rules=[r['id'] for r in by[k] if left<=r['offset']<right]
                if s['kind']=='condition':
                    mode={'if':'positive','unless':'exception','until':'termination',
                        'only when':'necessary','otherwise':'alternative'}[src[offset:end].lower()]
                elif s['kind']=='outcome':mode='failure' if 'fail' in src[offset:end].lower() else 'success'
                else:mode=s['kind']
                ctx.update(mode=mode,related=rules,state='interpretation-required')
            items.append(ctx)
    return items,{key:dict(**linked[key],uses=refs) for key,refs in arrivals.items()}

def extra_checks(units,layout,path,tables):
    records=[]
    with L.pdf.PdfDocument(path) as book:
        for sec in tables['sections']:
            extras=[r for r in sec['difficulties'] if not r['reference']]
            if not extras:continue
            u=units[sec['unit']];raw=u['text']
            sheet=book[u['pdf']-1]
            pdf=sheet.get_textpage()
            try:
                glyphs=''.join(chr(L.raw.FPDFText_GetUnicode(pdf,n)) for n in range(pdf.count_chars()))
                bounded=pdf.get_text_bounded()
                require(pin(bounded)==sec['comparison'])
                page=next(row for row in layout['units'] if row['unit']==u['id'])
                position=L.correspondence(raw,bounded,glyphs,page['disagreements'])
                for r in extras:
                    row=dict(id=f"d{len(records):03}",unit=u['id'],offset=r['offset'],dc=r['dc'],
                             family=r['family'],state='withheld',options=[],evidence=g.checksum(r))
                    end=r['end']; suffix=raw[end:end+120]
                    folded,locations=L.clean(suffix)
                    token,choices=variations(folded)
                    if token:
                        stop=end+locations[len(token)-1]+1
                        ids=position(r['offset'],stop)
                        if ids and (stop==len(raw) or not raw[stop].isalnum()):
                            require(''.join(glyphs[i] for i in ids).lower()==word(raw[r['offset']:stop]))
                            row.update(state='check-only',options=[dict(c,dc=r['dc']) for c in choices],
                                       end=stop,lines=L.boxes(sheet,pdf,ids),glyphs=ids)
                    records.append(row)
            finally:
                pdf.close()
                sheet.close()
    return records

def compile_review():
    units,layout,path=L.inputs()
    tables=trusted('atlas-tables',TABLES)
    source=trusted('atlas',ATLAS)
    images=trusted('atlas-images',IMAGES)
    require(all(x['revision']==layout['revision'] for x in (tables,source,images)))
    entries,arrivals=referenced(source,units,images)
    extras=extra_checks(units,layout,path,tables)
    return dict(format=1,authority='authoring-only',revision=layout['revision'],parent=ATLAS,
                permissions=[],markers=entries,dependencies=arrivals,extras=extras)
