"""Crosswalk from each regional decision to clauses, audiences and unresolved uses."""
from collections import defaultdict
import re
from atlas import g,L,require,trusted,ATLAS
from atlas_lexicon import lexicon
from atlas_conditions import checked,span,CONDITIONS,CLAIMS,FOLDER,stored
from atlas_effects import REGIONS
from atlas_identities import IDENTITIES,graph
from atlas_review3 import REVIEW

DICE='739cf598ab872ef2b9eee82c7e47c2565159c274a01eff2b4a5f264d18889424'

def alternatives(data,markers,units,idx,pages):
    # Adjacent prose alone is insufficient. Require an explicit leading
    # if-clause, one otherwise marker, adjacent sentences and a continuous
    # printed span without a new heading or nested qualification.
    approved={}
    holds={}
    for m in markers:
        if m.get('mode')!='alternative':continue
        name=m['id'];k=m['unit'];a,b=m['span']
        body=units[k]['text'];excerpt=body[a:b]
        earlier=[p for p in markers if p['unit']==k and p['kind']=='condition' and p['span'][1]==a-1]
        if len(earlier)!=1 or earlier[0]['id'] not in data['rows']:
            holds[name]='context'
            continue
        p,=earlier
        first=p['span'][0]
        sentence=[x for x in markers if x['unit']==k and x['kind']=='condition' and x['span']==m['span']]
        if (p['mode']!='positive' or p['offset']!=first or m['offset']!=a or len(sentence)!=1 or
            not excerpt.startswith('Otherwise, ') or not excerpt.endswith('.') or
            re.search(r'[;\[\]{}:!?“”]|\b[A-Z]{4,}\b',excerpt)):
            holds[name]='structure'
            continue
        if re.search(r'\b(?:if|except|provided|instead|unless|until|however|but)\b',excerpt,re.I):
            holds[name]='qualifier'
            continue
        whole=span(pages[k],idx[k],body,first,b)
        alt=span(pages[k],idx[k],body,a+len('Otherwise, '),b-1)
        if not whole or not alt or any(first<h['start']<b for h in pages[k]['headings']):
            holds[name]='position'
            continue
        cause=data['rows'][p['id']]
        require(p['id'] not in approved)
        if cause['unlinked']:
            holds[name]='reference'
            continue
        approved[p['id']]=dict(marker=name,unit=k,complete=whole,positive=cause['effect']['pin'],
                               negative=alt,proposition=cause['cause']['pin'])
    require(len(approved)+len(holds)==73)
    return dict(pairs=approved,held=holds)

def consequence(q,value):
    # Branches outside the inspected form retain their actual scope. A
    # missing branch never means that its opposite happened.
    if value is None:return dict(type='unspecified')
    if q['scope']=='audience':
        require(value['audience'] in ('actor','present'))
        if q['checks'][0]['kind']=='save':return dict(type='review',claim=g.checksum(value['fact']))
        return dict(type='memory',audience=value['audience'],claim=g.checksum(value['fact']))
    require(type(value) is str)
    if q['scope']=='discovery':return dict(type='discovery',claim=g.checksum(value))
    require(q['scope'] in ('flag','group-member'))
    return dict(type='flag',claim=g.checksum(value))

def build():
    data=checked()
    units,layout,_=L.inputs()
    review=stored()
    index=lexicon(units,layout)
    owners=graph()['records']['sites']
    require(review['revision']==data['revision']==layout['revision'])
    source=trusted('atlas-claims',CLAIMS)
    atlas=trusted('atlas',ATLAS)
    regional=trusted('regions-v2',REGIONS)
    path=FOLDER/'dice.json'
    g.src.ensure_private(path)
    require(g.digest(path)==DICE)
    dice=g.read(path)
    formulas={q['decision']:q for q in dice['cases']}
    held=set(dice['held'])
    markers=source['markers']
    pairs=alternatives(data,markers,units,index,review['pages'])
    scopes={}
    bycase=defaultdict(list)
    for m in markers:
        for name in m.get('related',[]):bycase[name].append(m)
    for group in review['groups']:
        sid=group['group']
        require(sid not in scopes and group['units'])
        scopes[sid]=dict(units={},controls=g.checksum(group['controls']))
        for k in group['units']:
            require(owners[k]['source']==units[k]['pin'])
            scopes[sid]['units'][k]=dict(source=units[k]['pin'],decisions=[],issues=[])
    originals={r['id']:r for r in atlas['rules']}
    checkedSpans={r['identity']:r for page in review['pages'].values() for r in page['positions'] if r['kind']=='check'}
    rows={}
    for q in regional['tests']:
        ident=q['id'];k=q['unit'];scope=scopes[q['region']]['units'][k]
        r=originals.pop(ident)
        require(all(q[f]==v for f,v in r.items() if f!='evidence'))
        require(r['state']=='bounded')
        proof=checkedSpans.pop(ident)
        require(proof['status']=='located' and proof['proof']['span']==[q['offset'],q['end']])
        require(q['evidence']['start']==q['offset'] and q['evidence']['end']==q['end'])
        conditions=[]
        for marker in bycase.pop(ident,[]):
            require(marker['unit']==k and marker['span'][0]<=q['offset']<marker['span'][1])
            if marker['kind']!='condition':continue
            context=marker['id']
            if context not in data['rows']:role='unresolved'
            else:
                item=data['rows'][context]
                def inside(side):return item[side]['start']<=q['offset'] and q['end']-1<=item[side]['end']
                role='predicate' if inside('cause') else 'result' if inside('effect') else 'unresolved'
            conditions.append(dict(marker=context,role=role))
        formula=None
        if q['checks'][0]['kind']=='save':
            if ident in formulas:
                claim=formulas.pop(ident)
                require(claim['unit']==k and claim['record']==q['record'] and claim['span'][0]==q['offset'])
                formula=g.checksum(claim)
            else:held.remove(ident)
        scope['decisions'].append(ident)
        rows[ident]=dict(region=q['region'],unit=k,record=q['record'],source=g.checksum(proof),
                         requirements=g.checksum(q['requires']),guards=g.checksum(q['options']),conditions=conditions,
                         saving=q['checks'][0]['kind']=='save',formula=formula,
                         branches=[consequence(q,q['failBranch']),consequence(q,q['passBranch'])])
    require(not bycase and not originals and not checkedSpans and not formulas and not held)
    group={k:r for d in scopes.values() for k,r in d['units'].items()}
    for m in markers:
        if m['kind']=='condition':
            if m['id'] in data['holds']:reason=data['holds'][m['id']]['reason']
            else:reason='awaiting-semantics'
        else:reason=m['kind']
        group[m['unit']]['issues'].append([m['id'],reason])
    require(len(group)==len(units) and len(rows)==164)
    return dict(format='branchbook.1',revision=layout['revision'],authority='rehearsal-only',
                permissions=[],inputs=[REGIONS,ATLAS,REVIEW,CONDITIONS,DICE,IDENTITIES],
                scopes=scopes,rows=rows,alternatives=pairs)

BRANCHBOOK='b2df77ae0cfc81786ca345250f6fd4629fa4e0ef6b35fe195eb09b7eb0570bd5'

def read():
    path=FOLDER/'branchbook.json'
    g.src.ensure_private(FOLDER,True)
    g.src.ensure_private(path)
    require(g.digest(path)==BRANCHBOOK)
    return g.read(path)

def compare_pair(marker,proposition,value):
    require(type(marker) is str and type(proposition) is str and (value is None or type(value) is bool))
    pair=read()['alternatives']['pairs'].get(marker)
    require(pair and pair['proposition']==proposition)
    if value is None:return None
    return pair['positive'] if value else pair['negative']['pin']
