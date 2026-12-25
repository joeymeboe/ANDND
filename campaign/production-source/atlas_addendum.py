"""Revisioned editor addendum to the original condition and save inventory.

A subscriber supplies the original view for this role and group. Nothing
overwrites its verdicts. New comparisons cannot enable a withheld action.
"""
from collections import Counter
import json
import atlas_alternatives as A
import atlas_expiries as E
import atlas_failure as F
import atlas_bundle as B
from atlas import require,g
from atlas_rulebook import bound

PARENTS=[B.BUNDLE,B.B.BRANCHBOOK,A.ALTERNATIVES,E.EXPIRIES,F.FAILURE]
def build():
    older=B.verified()
    alternatives=A.verified();expiry=E.verified();failure=F.verified()
    branch=B.B.read();history=branch['alternatives']
    base=older['groups'];rev=older['revision']
    require(all(v['revision']==rev and not v.get('permissions') for v in (older,alternatives,expiry,failure,branch)))
    # The two adjacent pairs had an earlier independent reading. Keep one
    # identity per branch. Check the cause and BOTH outcomes across readers.
    require({r['marker'] for r in history['pairs'].values()}==alternatives['pairs'].keys())
    for k,case in history['pairs'].items():
        second=alternatives['pairs'][case['marker']]
        require(second['authority']==k and second['unit']==case['unit'])
        require(second['yes']['pin']==case['positive'] and second['no']==case['negative'])
        require(second['term']['pin']==case['proposition'] and second['whole']==case['complete'])
    included=set(expiry['rows'])
    require(included<=alternatives['owners'].keys() and not included.intersection(alternatives['pairs'])
            and not included.intersection(alternatives['qualifiers']))
    records={e['id']:(n,e) for n,v in base.items() for e in v['records']}
    issues={i['entry']:i for v in base.values() for i in v['issues']}
    require(len(records)==sum(len(v['records']) for v in base.values()))
    groups={n:[] for n in base}
    def append(n,key,record,reading,mode,proof):
        row=dict(entry=key,owner=record['role'],prior=g.checksum(record),issue=issues[key]['identity'],
                 reading=reading,mode=mode,comparison=g.checksum([PARENTS,record,proof]))
        groups[n].append(row)
    contexts=A.P.checked()['contexts']
    for i,h in alternatives['owners'].items():
        k=contexts[h['context']]['unit']
        key=g.checksum(['cue-condition',k,i])
        n,r=records[key]
        require(r['kind']=='cue-condition' and r['state']=='withheld' and r['role']=='story'
                and r['unit']==k and h['prior']==g.checksum(r) and n==str(h['group']))
        require(issues[key]['reason']==h['reason'])
        mode=h['disposition'];reading='unresolved';proof=h
        if i in included:
            x=expiry['rows'][i]
            require(x['owner']==g.checksum(h) and x['unit']==k and x['group']==h['group'])
            mode,reading,proof=x['mode'],'limit',x
        elif i in alternatives['pairs']:
            reading='corroborated';proof=alternatives['pairs'][i]
        elif i in alternatives['qualifiers']:
            proof=alternatives['qualifiers'][i]
            reading='qualification';mode=proof['mode']
        append(n,key,r,reading,mode,proof)
    for name,v in failure['rows'].items():
        key=v['entry'];n,r=records[key]
        require(n==str(v['group']) and r['unit']==v['unit'] and r['role']=='rule'
                and r['kind']=='decision' and issues[key]['reason']=='unresolved-save')
        require(records[v['story']][0]==n and records[v['story']][1]['state']=='comparison')
        require(key==g.checksum(['decision',v['unit'],name]))
        append(n,key,r,'partial-save',v['mode'],v)
    for rows in groups.values():
        rows.sort(key=lambda r:r['entry'])
        require(len(rows)==len({q['entry'] for q in rows}))
    require(Counter(r['reading'] for rr in groups.values() for r in rr)==
        {'qualification':36,'corroborated':2,'limit':7,'partial-save':1,'unresolved':789})
    return dict(format='editor-addendum.1',revision=rev,parents=PARENTS,permissions=[],
                authority='comparison-only',groups=groups)

ADDENDUM="1ba501ae97ee0fddb98259ffcc6df582a1f9c258169bacc9269591cd386120e5"
def verified():
    return bound('addendum',ADDENDUM)

class Supplement:
    def __init__(self,revision):
        d=verified()
        require(d['revision']==revision and d['parents']==PARENTS and d['permissions']==[])
        self._prior=B.Curator(revision)
        self._groups=d['groups']
        self.revision=revision

    def export(self,prior,role,group):
        require(type(role) is str and role in B.ROLES and type(group) is int)
        original=self._prior.import_view(prior,role,group)
        scope=[B.BUNDLE,self.revision,role,group]
        refs={q['token']:q for q in original['records']}
        changes=[]
        for row in self._groups[str(group)]:
            if role not in ('source',row['owner']):continue
            token=g.checksum([*scope,row['entry']])
            previous=refs[token]
            require(previous['owner']==row['owner'] and previous['issue']==g.checksum([*scope,row['issue']]))
            changes.append(dict(token=token,issue=previous['issue'],reading=row['reading'],mode=row['mode'],
                receipt=g.checksum([ADDENDUM,scope,previous,row]),permissions=[]))
        return g.encode(dict(format='editor-supplement.1',revision=self.revision,role=role,group=group,
            authority='comparison-only',basis=ADDENDUM,parent=g.checksum(original),permissions=[],changes=changes))

    def inspect(self,prior,raw,role,group):
        require(type(raw) is bytes and 0<len(raw)<1000000 and raw==self.export(prior,role,group))
        return json.loads(raw,object_pairs_hook=g.src.unique)
