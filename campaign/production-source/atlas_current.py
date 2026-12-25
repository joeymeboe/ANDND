"""One revision for the five restricted readers after the late map and cell reviews."""
from atlas import g,require
from atlas_rulebook import bound
import atlas_edition as E
import atlas_cell_edges as C
import atlas_control_titles as T
import atlas_titles
from atlas_scope import source_index
import json

PARENTS=[E.EDITION,C.CELLS,T.TITLES,T.REMAINING,T.MEASURES]
def build():
    edition=E.verified();base=E.B.verified();cells=C.verified()
    first=T.verified();more=T.further();measures=T.dimensions()
    revision=edition['revision'];scope=source_index()
    require(cells['inputs'][0]==E.EDITION and more['inputs'][-1]==T.TITLES)
    require(measures['inputs'][:2]==[T.TITLES,T.REMAINING])
    require(all(q['revision']==revision and not q['permissions'] for q in [base,edition,cells,first,more,measures,scope]))
    groups={name:{} for name in edition['groups']}
    owners={entry:(name,r) for name,b in edition['groups'].items() for entry,r in b['issues'].items()}
    def add(key,role,kind,proof,reading):
        name,r=owners[key]
        require(r['owner']==role and r['state']=='withheld' and not r['comparisons'] and key not in groups[name])
        record,=[q for q in base['groups'][name]['records'] if q['id']==key]
        issue,=[q for q in base['groups'][name]['issues'] if q['entry']==key]
        require(record['kind']==kind and g.checksum([issue,record])==r['old'])
        groups[name][key]=dict(previous=r['previous'],owner=role,reading=reading,
                               proof=g.checksum([PARENTS,r,proof]),permissions=[])
    for key,r in cells['rows'].items():
        n,prior=owners[key]
        require(int(n)==r['group'] and prior['old']==r['parent'])
        add(key,'rule','cell',r,'bounded-cell')
    receipts=first['rows']|more['rows']
    require(len(receipts)==9 and measures['rows'].keys()<=receipts.keys())
    require(set(receipts)|more['held'].keys()==atlas_titles.verified()['held'].keys())
    for tag,record in scope['holds'].items():
        identity=record['identity']
        if identity not in receipts:continue
        key=g.checksum(['figure',record['unit'],tag])
        row=receipts[identity];written=measures['rows'].get(identity)
        require(row['source']==g.checksum(record) and row['scope']==record['scope'])
        if written:require(written['reference']==g.checksum(row) and not written['permissions'])
        add(key,'map','figure',[row,written],'written-square' if written else 'single-frame')
    require(sum(map(len,groups.values()))==14)
    return dict(format='review-join.1',revision=revision,inputs=PARENTS,groups=groups,permissions=[],authority='reference-only')

CURRENT='2cd6640897772a28a6331eb6b2a090c7cbdf1ebb899088a0155934f5311ebbe9'
def verified():
    return bound('current-edition',CURRENT)

class Editor:
    def __init__(self,revision):
        data=verified()
        require(data['revision']==revision and data['inputs']==PARENTS and not data['permissions'])
        self._groups=data['groups']
        self._prior=E.Editor(revision)
        self._cells=C.Reader(revision)
        self._cache={}

    def export(self,role,group):
        original=self._prior.export(role,group)
        if (role,group) in self._cache:return self._cache[role,group]
        doc=json.loads(original,object_pairs_hook=g.src.unique)
        revision=doc['revision'];address=[E.B.BUNDLE,revision,role,group]
        changes={g.checksum([*address,k]):v for k,v in self._groups[str(group)].items()
                 if role in ('source',v['owner'])}
        for receipt in doc['issues']:
            token=receipt['token'];new=changes.pop(token,None)
            if new:
                require(receipt['state']=='withheld' and not receipt['evidence'] and not new['permissions']
                    and receipt['issue']==g.checksum([*address,new['previous']]) and receipt['owner']==new['owner'])
                receipt['evidence'].append(dict(reading=new['reading'],proof=g.checksum([CURRENT,address,receipt,new])))
            receipt['receipt']=g.checksum([CURRENT,address,receipt])
        require(not changes)
        doc.update(format='restricted-edition.2',edition=CURRENT,parent=g.checksum(json.loads(original)))
        raw=g.encode(doc)
        self._cache[role,group]=raw
        return raw

    def restore(self,raw,role,group):
        require(type(raw) is bytes and 0<len(raw)<8000000 and raw==self.export(role,group))
        return json.loads(raw,object_pairs_hook=g.src.unique)

    def condition(self,raw,role,group,token):
        self.restore(raw,role,group)
        return self._prior.condition(self._prior.export(role,group),role,group,token)

    def cell(self,raw,role,group,token,face):
        self.restore(raw,role,group)
        compare=self._cells.bind(self._prior.export(role,group),role,group)
        old=compare(token,face)
        return dict(proof=g.checksum([CURRENT,role,group,token,face,old]),authority='comparison-only',
                    quantity=None,permissions=[])
