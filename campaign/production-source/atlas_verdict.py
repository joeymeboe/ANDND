"""Join the remaining verdict *directions* to a cited check, never to its effect.

The original outcome and regional registers stay sealed. The two independent
check samples lack the authorization to become visits or infer recipients.
"""
import re

import actor_outcomes as outcomes
import atlas_bundle as bundle
import atlas_claims as syntax
import atlas_ocr as optical
import atlas_predicates as predicates
import atlas_resolutions as resolution
from atlas import L,g,pin,require,trusted
from atlas_conditions import span
from atlas_lexicon import iou
from atlas_rulebook import bound
from visual_review import poppler

INPUTS=dict(outcomes=outcomes.PIN,source=outcomes.SOURCE,claims=predicates.CLAIMS,
            bundle=bundle.BUNDLE,branches=resolution.BRANCHBOOK,regional=resolution.REGIONS,
            rulings=resolution.RESOLUTIONS,optical=optical.INVENTORY)
COMPACT=re.compile(r'\bDC\.([1-9]\d?) ([A-Z][a-z]+) \(([A-Z][a-z]+)\) check\b')
GATES=re.compile(r'\b(?:if|when|unless|or|until|otherwise|except|instead|check|save|DC)\b|[;:?!]',re.I)


def run(words,text,proof,index,low_prefix=0):
    """Require one optical run, adjacent to the same indexed tokens.

    Two adjacent glyphs can be joined optically and vice versa. Never use a
    lower confidence digit to decide the threshold. A compact prefix requires
    independent confirmation by a second render in compact().
    """
    a,b=proof['start'],proof['end']
    target=syntax.word(text[a:b])
    hits=[]
    for i in range(len(words)):
        buf=''
        for j in range(i,min(i+48,len(words))):
            buf+=syntax.word(words[j][5])
            if not target.startswith(buf):break
            if buf==target:
                hits.append((i,j+1))
                break
    require(len(hits)==1)
    (i,j),=hits
    lo,hi=proof['proof']['indices']
    seen=[v[6] for v in index['spans'][lo:hi] if v[5]=='optical']
    require(len(seen)>=2 and seen==sorted(set(seen)) and i<=seen[0] and seen[-1]<j)
    require(i+low_prefix<j and all(v[4]>=70 for v in words[i+low_prefix:j]))
    return dict(indices=[i,j],pin=g.checksum(words[i:j]),source=proof['pin'])


def compact(path,unit,index,proof,stream,reading,match):
    """Validate punctuation and numeric glyphs independently of page OCR."""
    i,j=reading['indices']
    require(j-i==5 and stream[i][5]=='DC' and stream[i+1][5]==match[1])
    lo,hi=proof['proof']['indices']
    first,*suffix=index['spans'][lo:hi]
    target=unit['text'][first[0]:first[1]]
    require(target=='DC.'+match[1] and first[5]=='glyph' and len(suffix)==3)
    require([v[6] for v in suffix]==list(range(i+2,j)))
    # Project the verified CropBox glyph to the MediaBox in a separate local
    # renderer. No dictionary of expected numbers or token choices is used.
    with L.pdf.PdfDocument(path) as book:
        page=book[unit['pdf']-1]
        try:
            require(page.get_rotation()==0)
            cl,_,_,ct=page.get_bbox()
            ml,_,_,mt=page.get_mediabox()
        finally:page.close()
    image=poppler(path,unit['pdf'],4)
    x,y,r,b=[round((n/3+(cl-ml if j%2==0 else mt-ct))*4) for j,n in enumerate(first[4])]
    crop=[x-6,y-8,r+6,b+8]
    require(0<=crop[0]<crop[2]<=image.width and 0<=crop[1]<crop[3]<=image.height)
    api,h=optical.engine()
    try:sample=optical.words(api,h,image.crop(crop),4,7)
    finally:api.TessBaseAPIDelete(h)
    v,=sample['words']
    require(v[5]==target and v[4]>=70 and not sample.get('discarded'))
    require(iou(v,[6,8,r-x+6,b-y+8])>=750)
    return dict(crop=crop,pixels=sample['pixels'],reading=g.checksum(sample),confidence=v[4],
                target=pin(target),engine=optical.ENGINE,model=optical.MODEL)


def build():
    units,layout,path=L.inputs()
    previous=outcomes.verified()
    source=trusted('outcome-sources',outcomes.SOURCE)
    claims=trusted('atlas-claims',predicates.CLAIMS)
    regions=trusted('regions-v2',resolution.REGIONS)
    branches=resolution.read()
    rulings=resolution.verified()
    base=bundle.verified()
    for packet in [previous,source,claims,branches,rulings,base]:
        require(packet['revision']==layout['revision'] and not packet.get('permissions'))
    require(not previous['approvedEndings'] and regions['authority']=='rehearsal-only')
    require(previous['authority']=='comparison-only' and base['authority']=='authoring-only')
    old={v['id']:v for v in source['markers']}
    markers={v['id']:v for v in claims['markers']}
    groups={k:int(n) for n,v in base['groups'].items() for k in v['units']}
    pages=predicates.stored()['pages']
    lex=predicates.lexicon(units,layout)
    scans=optical.readings(units,layout)
    unbound=[v for v in previous['verdicts'] if not v['binding']]
    require(len(previous['verdicts'])==25 and len(unbound)==3)
    attached=[(k,m.start()) for k,u in units.items() for m in COMPACT.finditer(u['text'])]
    rows={}
    for prior in unbound:
        marker=prior['id'];cue=old[marker];m=markers[marker]
        k=cue['unit'];unit=units[k];body=unit['text'];first,last=m['span']
        require(m['kind']==cue['kind']=='outcome' and m['unit']==k and cue['region']==unit['section'])
        require(m['location'] and not m['related'] and cue['state']==prior['disposition']=='withheld')
        require(not cue['binding'] and not prior['permissions'] and prior['position']==cue['position'])
        require(prior['review']==g.checksum(cue) and cue['context']==outcomes.proof(unit,first,last))
        require(m['sentence']==pin(body[first:last]) and cue['evidence']==outcomes.proof(unit,m['offset'],m['end']))
        success=m['mode']=='success'
        require(m['mode'] in ('success','failure') and prior['direction']==cue['direction']==('pass' if success else 'fail'))
        a=m['offset'];phrase='on a success' if success else 'on a failed save';b=a+len(phrase)
        require(first<=a<m['end']<=b<last and body[a:b].lower()==phrase and body[b] in ',. ')
        entries=base['groups'][str(groups[k])]['records']
        def link(kind,ident,role,state):
            token=g.checksum([kind,k,ident])
            ref,=[q for q in entries if q['id']==token]
            require(ref['role']==role and ref['unit']==k and ref['kind']==kind and ref['state']==state)
            return token
        story=link('cue-outcome',marker,'story','withheld')
        def prove(start,end):
            value=span(pages[k],lex[k],body,start,end)
            require(value and value['start']==start and value['end']==end)
            return value
        words=scans[k]['layers'][0]['words']
        verdict=prove(a,b)
        direction=run(words,body,verdict,lex[k])
        def between(values,l,r):
            return [v for v in values if v['unit']==k and l<=v['offset']<r]
        expected=[]
        if first==a:
            # A previously bound success immediately follows this save.
            # Its complete sentence precedes the missing failure direction.
            require(not success and body[b]==',')
            decision=max((v for v in regions['tests'] if v['unit']==k and v['end']<=a),key=lambda v:v['end'])
            start=decision['offset'];end=decision['end'];ident=decision['id']
            require(re.fullmatch(r'\. On a successful save, [^.,:;]+\. ',body[end:a]))
            require(decision['region']==cue['region'] and decision['state']=='bounded')
            option,=decision['checks']
            require(option['kind']=='save' and branches['rows'][ident]['saving'])
            require(branches['rows'][ident]['record']==decision['record'])
            previous_pass,=[x for x in previous['verdicts'] if x['binding'] and x['binding']['decision']==ident]
            require(previous_pass['direction']=='pass' and previous_pass['binding']['record']==decision['record'])
            earlier=old[previous_pass['id']]
            require(earlier['unit']==k and earlier['evidence']['start']==end+2)
            missing,proved=rulings['branches'][ident]['branches']
            require(not missing and proved['condition']=='reference' and proved['end']==a-1)
            expected=[previous_pass['id']]
            entry=link('decision',ident,'rule','comparison')
            info=dict(mode='regional',entry=entry,decision=ident,record=decision['record'],
                      opposite=g.checksum(previous_pass),comparison=g.checksum(proved))
            checks=[decision]
        elif success:
            # One compact punctuation variant outside the earlier DC parser.
            # Keep it distinct from both regional and extra-check identifiers.
            match,=COMPACT.finditer(body,first,a)
            start,end=match.span()
            require(attached==[(k,start)] and body[end:end+2]==', ' and b==last-1 and body[b]=='.')
            require(not GATES.search(body[end:a]))
            suffix=syntax.word(body[match.start(2):end])
            token,options=syntax.variations(suffix)
            form,=options
            require(token==suffix and form['kind']=='skill' and 1<=int(match[1])<=30)
            option=dict(**form,dc=int(match[1]))
            info=dict(mode='compact',entry=g.checksum(['editor-comparison',story,unit['pin'],start,end]))
            checks=[]
        else:
            extra,=between(claims['extras'],first,a)
            start=extra['offset'];end=extra['end']
            option,=extra['options']
            require(extra['state']=='check-only' and option['kind']=='save' and option['dc']==extra['dc'])
            require(not GATES.search(body[end:a]))
            require(re.fullmatch(r', taking [A-Za-z0-9]{2} \([1-9]\d?d[1-9]\d?\) \w+ damage ',body[end:a]))
            info=dict(mode='extra',entry=link('extra',extra['id'],'rule','comparison'),
                      check=extra['id'],record=g.checksum(extra))
            checks=[extra]
        require(between(regions['tests'],start,b)+between(claims['extras'],start,b)==checks)
        require([v['id'] for v in between(claims['markers'],start,b)]==expected+[marker])
        require(not any(h['start']<b and start<h['end'] for h in pages[k]['headings']))
        full=prove(start,b);threshold=prove(start,end)
        prefix=2 if info['mode']=='compact' else 0
        checkrun=run(words,body,threshold,lex[k],prefix)
        if prefix:info['independent']=compact(path,unit,lex[k],threshold,words,checkrun,match)
        else:require(threshold['proof']['allOptical'])
        s,t=checkrun['indices'];i,j=direction['indices']
        if info['mode']=='extra':
            # The intervening amount disagrees between layers. Bind only
            # the grammatical direction and explicitly exclude the amount.
            gap=body[end:a].strip(', ').split()
            passage=[z[5] for z in words[t:i]]
            require(len(gap)==len(passage)==5 and gap[0]==passage[0] and gap[2:]==passage[2:])
            require(not gap[1].isdigit() and passage[1].isdigit() and all(z[4]>=70 for z in words[t:i]))
            require(syntax.word(words[i][5])=='ona' and j-i==3)
            info['excluded']=g.checksum([pin(body[end:a]),words[t:i]])
        else:
            sequence=run(words,body,full,lex[k],prefix)
            require(sequence['indices']==[s,j])
            info['sequence']=sequence
        rows[marker]=dict(**info,story=story,unit=k,region=cue['region'],group=groups[k],passes=success,
            option=option,threshold=threshold,verdict=verdict,span=full,thresholdRun=checkrun,
            verdictRun=direction,source=g.checksum(prior),permissions=[])
    require(len({r['entry'] for r in rows.values()})==len(rows)==3)
    return dict(format='verdict.1',authority='comparison-only',revision=layout['revision'],
                inputs=INPUTS,rows=rows,permissions=[],approvedEndings=[])


VERDICT='53c219b23822ec253670e13c7a2df1723624e1ac0bf3b31bfbed6fd67b1b3776'


def verified():
    return bound('verdict',VERDICT)


def publish():
    doc=build()
    require(g.checksum(doc)==VERDICT)
    return optical.seal(optical.FOLDER,'verdict.json',doc)
