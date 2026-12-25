"""Compiled comparison contracts for explicit source rules and unique items.

A bound threshold is a candidate for a rehearsal, never permission to traverse
an inferred route. A search and a transfer are distinct local observations.
"""
from collections import defaultdict
from atlas import g,require,trusted
from atlas_identities import inputs,key,graph,IDENTITIES,PACKAGE
from atlas_branchbook import read,BRANCHBOOK,REGIONS
from atlas_assignments import ASSIGNMENTS
from atlas_ocr import FOLDER

def bound(name,digest):
    path=FOLDER/(name+'.json')
    g.src.ensure_private(FOLDER,True)
    g.src.ensure_private(path)
    require(g.digest(path)==digest)
    return g.read(path)

def build():
    records,_,_,inventory=inputs()
    sources=graph()
    book=read()
    index=sources['records']['entries']
    plan=bound('assignments',ASSIGNMENTS)
    require(plan['revision']==book['revision']==sources['revision'])
    by={r['id']:r for r in records}
    ids={k:key(r['kind'],k) for k,r in by.items()}
    issues=defaultdict(list)
    package=g.read(g.SOURCE/'package.json')
    require(package['records']==records and g.digest(g.SOURCE/'package.json')==PACKAGE)
    for issue in package['issues']:
        for target in issue['targets']:
            if target in ids:issues[ids[target]].append(g.checksum(issue))
    tests=trusted('regions-v2',REGIONS)['tests']
    def checked(r):
        i=ids[r['id']]
        require(r['access']=='gm' and r['basis']=='explicit' and index[i]['source']==g.checksum(r))
        return dict(source=index[i]['source'],units=list(r['evidence']),issues=issues[i],
                    refs=index[i]['uses'],kind=r['kind'])
    def loc(r,k,kind):
        require(k in r['refs'] and by[k]['kind']==kind and by[k]['basis']=='explicit')
        require(ids[r['id']] in index[ids[k]]['usedBy'])
        return ids[k]
    def sites(r,values):
        return [loc(r,k,'place') for k in values]
    def assignment(r,k):
        out,=[a for a,v in plan['associations'].items() if v['id']==ids[r['id']] and v['place']==loc(r,k,'place')]
        return out
    items={};rules={};links=defaultdict(list)
    for r in records:
        if r['kind']=='route' and 'rule' in r['data']:
            d=r['data']
            require(d['rule'] in r['refs'] and by[d['rule']]['data']['gate']==d['gate'] and r['basis']=='inferred')
            links[d['rule']].append(r)
        if r['kind']!='item':continue
        d=r['data']
        where=loc(r,d['at'],'place')
        entry=dict(**checked(r),at=where,citation=assignment(r,d['at']),quantity=d.get('quantity'),
            search=g.checksum(d['discovery']) if 'discovery' in d else None)
        if 'boundary' in d:
            require('quantity' not in d and len(d['contents'])>0)
            entry.update(scope='withheld',boundary=g.checksum([d['boundary'],d['transfer'],d['contents']]))
        else:
            require(type(d['quantity']) is int and d['quantity']==1)
            entry.update(scope='unique')
            for field,kind in [('opens','place'),('rest','place'),('child','npc'),('author','npc')]:
                if field in d:entry[field]=loc(r,d[field],kind)
            require(('rest' in d)==('child' in d))
        items[ids[r['id']]]=entry
    for r in records:
        if r['kind'] not in ('rule','feature'):continue
        d=r['data'];name=ids[r['id']]
        out=rules[name]=dict(**checked(r),alternatives=[],bindings=[],sites=[],related=[],inferred=[])
        if 'gate' in d:
            gates=links.pop(r['id'])
            require(gates and all(set(x['evidence'])&set(r['evidence']) for x in gates))
            out.update(type='gate',condition=g.checksum(d['condition']),
                related=[loc(r,v,by[v]['kind']) for v in d['related']],inferred=[ids[x['id']] for x in gates])
        elif 'stops' in d:
            require(all(type(d[k]) is int and d[k]>0 for k in ['widthFt','limitLb']))
            stops=sites(r,d['stops'])
            out.update(type='capacity',condition=g.checksum(d['eligible']),sites=stops,
                       bell=loc(r,d['bellAt'],'place'),width=d['widthFt'],limit=d['limitLb'])
        elif 'at' in d:
            places=d['at'] if type(d['at']) is list else [d['at']]
            out.update(type='local',sites=sites(r,places),bindings=[assignment(r,v) for v in places])
            if 'subject' in d:
                out.update(item=loc(r,d['subject'],'item'),benefit=loc(r,d['benefit'],'fact'),
                           event=loc(r,d['event'],'event'),success=g.checksum(d['success']))
                require(items[out['item']]['at'] in out['sites'])
            else:out.update(condition=g.checksum(d['state']))
        elif 'decorations' in d:
            out.update(type='inspection',sites=sites(r,d['decorations']),study=loc(r,d['study'],'place'),
                       result=g.checksum(d['effect']),extra=g.checksum(d['research']))
        elif 'fogTurn' in d:out.update(type='sequence',clauses=[g.checksum(d[k]) for k in ('initial','fogTurn','release')])
        else:
            require(type(d['tunnelWidthFt']) is int and d['tunnelWidthFt']>0)
            out.update(type='width',width=d['tunnelWidthFt'],condition=g.checksum(d['discovery']),
                       result=g.checksum(d['inside']))
        threshold=d.get('dc')
        if threshold is None:
            out['status']='predicate-only'
            continue
        require(type(threshold) is int and 1<=threshold<=40)
        skill=(d.get('skill') or d.get('inspection') or '').casefold()
        trained='dexterity' in skill and 'thieves' in skill
        out['threshold']=threshold
        out['trained']=trained
        for q in tests:
            if q['unit'] not in r['evidence'] or q['scope']=='group-member' or len(q['checks'])!=1:continue
            c=q['checks'][0]
            if c['dc']!=threshold or q['trained']!=trained:continue
            if trained:
                if (c['kind'],c['ability'])!=('ability','dex'):continue
            elif skill:
                if c['kind']!='skill' or c['skill'].casefold()!=skill:continue
            elif r['kind']!='feature':continue
            link=book['rows'][q['id']]
            require(link['record']==q['record'] and link['unit']==q['unit'])
            place=q['options'].get('place')
            site=ids.get('place.'+place) if place else None
            if place:require(site)
            out['alternatives'].append(dict(id=q['id'],check=g.checksum(c),record=q['record'],place=site,
                guards=link['guards'],requires=link['requirements'],unit=q['unit']))
        local=[v for v in out['alternatives'] if v['place'] and v['place'] in out['sites']]
        if local:
            require(len(set(v['place'] for v in local))==len(local))
            out['status']='site-match'
        elif len(out['alternatives'])==1:
            out['status']='single-comparison'
        else:out['status']='competing' if out['alternatives'] else 'unmatched'
        if out['issues']:out['status']='source-review'
    require(not links and len(rules)==19 and len(items)==6)
    observed=[]
    for row in inventory:
        if row['kind']!='decision':continue
        t=ids[row['target']]
        observed.append(dict(source=g.checksum(row),target=t,record=index[t]['source'],
             shared=row['unit'] in by[row['target']]['evidence']))
    return dict(format='local-claims.1',revision=sources['revision'],authority='comparison',permissions=[],
        inputs=[PACKAGE,IDENTITIES,BRANCHBOOK,REGIONS,ASSIGNMENTS],items=items,rules=rules,observed=observed)

RULEBOOK='38f3f561dd992b7b88c77e796990b00310d75aad7c4a210a61237ca8aae5e187'

def verified():
    return bound('rulebook',RULEBOOK)
