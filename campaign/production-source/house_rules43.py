"""Reconcile the private room definitions with the pinned local inventory."""
from collections import Counter
import os
from hashlib import sha256
import house_inventory43 as H
import house_conditions43 as C
from atlas import require,g,L

AUTHOR='75de04e5070542979352956c14d833cd48665a01e1c3d4e7aad7c40fc8691625'
NOTES='b5b8ee211e128165b4435d9c4651697b24b0cd66c92d163feeca0ac573990afe'
CONDITIONS='68c6943abbd5f2479711884f769ced46071c50fc1e0c7362039c0f2b850860b4'
OUT=H.ROOT/'rules43.json'
CATEGORIES=['inhabitants','dialogue','objects','hazards','checks','clues','encounters','alternatives']
def pinned(file,pin):
    g.src.ensure_private(file)
    b=file.read_bytes()
    require(sha256(b).hexdigest()==pin)
    return b

def build():
    inv=H.verified()
    events=H.A.read(C.DEST,CONDITIONS)
    require(C.build()==events)
    original=H.A.read(H.A.OUTPUT,H.ADMISSION)
    old=H.A.read(H.A.BASE/'introductory-review.json',original['sources'][3])
    records,ids=H.material()
    book=H.ROOT/'author43.py'
    author={}
    exec(compile(pinned(book,AUTHOR),str(book),'exec'),author)
    pinned(H.ROOT/'rulings43.md',NOTES)
    require(len(ids)==len(records)==len(inv['records']))
    by={v['place']:k for k,v in inv['places'].items()}
    routes={v['edge']:k for k,v in inv['routes'].items()}
    def ref(i):
        k=ids[records[i]['id']]
        require(inv['records'][k]['source']==g.checksum(records[i]))
        return k
    def room(i):return by[ref(i)]
    def cells():return {cat:[]for cat in CATEGORIES}
    layout={}
    require(len(by)==len(author['descriptions']))
    for n,line in enumerate(author['descriptions']):
        p=room(n)
        r=inv['places'][p]
        require(r['traversable']==(line!='-'))
        layout[p]=dict(reference=ref(n),name=author['names'].get(n,r['label']),line=line,
            category=cells(),rules=[],legacy={},visitable=r['traversable'],
            level=records[n]['data']['level'],smoke=n in author['smoke'],sound=author['sound'].get(n))
        if r['traversable']:layout[p]['category']['objects'].append('description')
        if layout[p]['smoke']:layout[p]['category']['hazards'].append('conditional-air')
        if layout[p]['sound']:layout[p]['category']['clues'].append('sound')
        for num in author['cast'].get(n,[]):
            require(records[num]['kind']=='npc')
            layout[p]['category']['inhabitants'].append(ref(num))
    actions={}
    items={}
    for k,q in author['items'].items():
        items[k]={**q,'at':room(q['at']),'source':ref(q['source'])}
        require(q['units']>=1)
    for k,q in author['actions'].items():
        p=room(q['at'])
        row=layout[p]
        require(row['visitable']and k not in actions and q['who'] in ('self','present'))
        act=actions[k]={**q,'source':ref(q['source']),'at':p,
            'person':ref(q['person']) if q['person'] is not None else None}
        if act['person']:
            require(act['person'] in row['category']['inhabitants'])
            row['category']['dialogue'].append(k)
        if q['op']=='take':require(items[q['grant']]['at']==p)
        require((q['dc']>0)==(q['op']=='check')==bool(q['skill']))
        if q['skill']:row['category']['checks'].append(k)
        row['category']['objects' if q['op']=='take' else 'clues'].append(k)
        row['rules'].append(k)
    require(all('take-'+i in actions for i in items))
    gates={}
    for n,src in enumerate(records):
        if src['kind']!='route':continue
        edge=routes[ref(n)]
        link=inv['routes'][edge]
        rule=src['data']['gate']
        mode,search,operate,skill,dc=author['gates'][rule]
        require(src['data']['twoWay'])
        if link['gate']:
            cited=next(x for x in records if ids[x['id']]==link['gate'])
            require(cited['data']['gate']==rule and (cited['data']['dc'] or 0)==dc)
        else:require(mode=='free')
        gates[edge]=dict(source=ref(n),rule=link['gate'],mode=mode,search=search,operate=operate,skill=skill,
            dc=dc,condition='H.2.1' if mode=='spring' else 'H.2.2',
            cost='one-crossing',audience='travelers',fromSide=link['a'],toSide=link['b'])
        for p in (link['a'],link['b']):
            if dc:layout[p]['category']['checks'].append(edge)
            if mode!='free':layout[p]['category']['alternatives'].append(edge)
            if link['mode'] in ('door','panel'):layout[p]['category']['hazards'].append(edge)
    require(gates.keys()==inv['routes'].keys())
    fights={}
    for k,(n,where,op,avoid,label) in author['fights'].items():
        at=[room(i)for i in where]
        if not at:at=[p for p,t in layout.items() if t['level'] in ('ground','second','third','attic')]
        fights[k]=dict(source=ref(n),at=at,on=op,avoid=avoid,label=label,
            count=records[n]['data'].get('count',1),pending='H.3.2',witness='present')
        for p in at:
            cat=layout[p]['category']
            for name in ('encounters','alternatives','inhabitants'):cat[name].append(k)
    require({ref(i) for i,x in enumerate(records) if x['kind']=='encounter'}<={f['source'] for f in fights.values()})
    special={}
    for k,n,where,kind,owner,gap in author['special']:
        at=[room(i) for i in where] or [p for p,x in layout.items() if x['visitable'] and x['level'] in ('ground','second','third','attic')]
        special[k]=dict(source=ref(n),at=at,kind=kind,owner=owner,gap=gap)
        for p in at:layout[p]['category'][{'hazard':'hazards','clue':'clues'}.get(kind,'alternatives')].append(k)
    # Distinguish a reviewed absence from a missing definition, including the index.
    for p,t in layout.items():
        t['absent']={cat:dict(source=t['reference'],basis='index' if not t['visitable'] else 'no-local-case')
            for cat,v in t['category'].items() if not v}
    for group,links in author['legacy'].items():
        for row in old[group]:
            p=row['place']
            target=links.get(row['id'],row['id'])
            require(target in actions or target in ('gate:spring','gate:latch','fight:armor','special:pressure',
                'entry:sound','room:description','stop:withdraw','exit:aging'))
            k=group+'/'+row['id']
            require(k not in layout[p]['legacy'])
            layout[p]['legacy'][k]=target
    locations={k:room(n) for k,n in author['locations'].items()}
    # One local rule or a reason for exclusion for every pinned record.
    reviewed={}
    for n,x in enumerate(records):
        k=ref(n)
        group=x['kind']
        task=('H.2.3' if group in ('map','route') else 'H.3.2' if group=='encounter' else
            'H.3.3' if group=='quest' else 'H.1' if group in ('overview','faction','relation') else
            'P.2.2' if n==169 else 'H.3.1')
        reviewed[k]=dict(kind=group,owner=task,local=by.get(k,routes.get(k)),conditions=x['data'],
            status='background' if group in ('relation','faction','overview') or n in (145,146,156) else 'required')
    require(inv['records'].keys()==reviewed.keys())
    units=L.inputs()[0]
    proofs={}
    for name,n in author['traces'].items():
        key=f'u.pdf{n:03}'
        require(units[key]['pin']==inv['pages'][key])
        proofs[name]=key
    proofs['supportSpan']=[4290,4335,sha256(units[proofs['support']]['text'][4290:4335].encode()).hexdigest()]
    proofs['closingSpan']=old['rules']['doorProof']
    return dict(format='house.rules.1',edition=inv['edition'],revision=inv['revision'],scene=inv['scene'],
        authority='specification-only',permissions=[],sources=[H.PIN,CONDITIONS,AUTHOR,NOTES,original['sources'][3]],
        rooms=layout,actions=actions,items=items,gates=gates,special=special,fights=fights,actors=[ref(i) for i in (148,150,147,149)],
        locations=locations,reviewed=reviewed,proofs=proofs)

if __name__=='__main__':
    os.umask(0o077)
    data=build()
    print(H.publish(OUT,data))
    print({k:len(data[k])for k in ('rooms','actions','items','gates','special','fights','reviewed')})
    print({cat:sum(bool(x['category'][cat])for x in data['rooms'].values())for cat in CATEGORIES})
    print(sum(len(x['legacy'])for x in data['rooms'].values()))
