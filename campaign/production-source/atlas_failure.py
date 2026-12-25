"""Bind a confirmed failed save to an existing, fully proved proposition.
No new predicate, subject, fallback, treatment or follow-up is inferred.
"""
import re
import atlas_bundle as B
import atlas_predicates as P
import atlas_resolutions as R
from atlas import trusted,require,g,pin,L
from atlas_conditions import span
from atlas_ocr import FOLDER,seal
from atlas_rulebook import bound

INPUTS=[B.BUNDLE,P.PREDICATES,R.RESOLUTIONS,B.SPECIAL,R.BRANCHBOOK,R.REGIONS,R.ATLAS,P.CLAIMS]
PREMISE=re.compile(r'If the [A-Za-z]+ fails a ')


def build():
    bundle=B.verified()
    predicates=P.verified()
    resolutions=R.verified()
    special=trusted('actor-specials-v1',B.SPECIAL)
    book=R.read()
    tests=trusted('regions-v2',R.REGIONS)
    atlas=trusted('atlas',R.ATLAS)
    claims=trusted('atlas-claims',P.CLAIMS)
    units,layout,_=L.inputs()
    revision=layout['revision']
    for v in (bundle,predicates,resolutions,special,book,atlas,claims):
        require(v['revision']==revision and not v.get('permissions'))
    require(bundle['authority']=='authoring-only' and tests['authority']=='rehearsal-only')
    cases={q['id']:q for q in tests['tests']}
    originals={q['id']:q for q in atlas['rules']}
    groups={u:int(n) for n,v in bundle['groups'].items() for u in v['units']}
    marks={m['id']:m for m in claims['markers']}
    pages=P.stored()['pages']
    index=P.lexicon(units,layout)
    outstanding=set(resolutions['held'])-{v['decision'] for v in special['cases']}
    require(len(outstanding)==9)
    rows={}
    for ctx,p in predicates['added'].items():
        if len(p['checks'])!=1 or p['checks'][0] not in outstanding:continue
        i,=p['checks']
        if p['operators']!=['positive'] or p['directive'] or p['otherwise'] is not None:continue
        m,=p['ids']
        marker=marks[m];decision=book['rows'][i];q=cases[i]
        k=q['unit'];start=q['offset'];end=q['end'];body=units[k]['text']
        first,last=marker['span']
        require(p['unit']==marker['unit']==decision['unit']==k and p['source']==units[k]['pin'])
        require(marker['related']==[i] and p['context']==marker['sentence']==pin(body[first:last]))
        require(all(q[key]==value for key,value in originals[i].items() if key!='evidence'))
        require(q['state']=='bounded' and len(q['checks'])==1 and q['checks'][0]['kind']=='save')
        require(q['record']==decision['record'] and decision['saving'] and not decision['formula'])
        require(decision['conditions']==[dict(marker=m,role='unresolved')])
        # Only the newer proposition supplies the missing clause boundary.
        # Do not replace either original branch flag or invent an opposite.
        if not PREMISE.fullmatch(body[first:start]) or body[end:end+2]!=', ' or body[last-1]!='.':continue
        require(marker['offset']==first and marker['end']==first+2)
        require(not any(first<=h['start']<last for h in pages[k]['headings']))
        def proof(a,b):
            v=span(pages[k],index[k],body,a,b)
            require(v and v['proof']['allOptical'])
            return v
        term=proof(first+3,end)
        consequence=proof(end+2,last-1)
        whole=proof(first,last)
        require(p['terms']==[term] and p['complete']==whole and p['consequence']==consequence)
        require(p['cues']==[proof(first,first+2)] and term['start']<start and term['end']==end)
        require(term['pin']!=consequence['pin'] and consequence['start']==end+2)
        group=groups[k];batch=bundle['groups'][str(group)]
        entry=g.checksum(['decision',k,i]);story=g.checksum(['cue-condition',k,m])
        for token,who in ((entry,'rule'),(story,'story')):
            record,=[x for x in batch['records'] if x['id']==token]
            require(record['role']==who and record['state']=='comparison' and record['unit']==k)
        require([x['reason'] for x in batch['issues'] if x['entry']==entry]==['unresolved-save'])
        require(i not in rows)
        rows[i]=dict(group=group,unit=k,region=q['region'],record=q['record'],marker=m,context=ctx,
                     entry=entry,story=story,proof=whole,term=term,consequence=consequence,mode='failure-only')
    require(len(rows)==1)
    return dict(format='failure.1',authority='comparison-only',revision=revision,permissions=[],
                inputs=INPUTS,rows=rows,held=sorted(outstanding-set(rows)))


FAILURE='f16af7116404700d35fb1b5f3e57e505492626cb815b31843e760a2bf3195138'


def verified():
    return bound('failure',FAILURE)


def publish():
    doc=build()
    require(g.checksum(doc)==FAILURE)
    return seal(FOLDER,'failure.json',doc)
