"""Join all five editor roles by revision without exporting source wording.

One issuer reopens the original package with the common checker. The older
review scope is preserved. No declaration here can change the play package.
"""
from collections import Counter,defaultdict
from hashlib import sha256
import json
from campaign.check import validate
from atlas import g,L,require,trusted,ROLES
from atlas_identities import graph,IDENTITIES,PACKAGE
from atlas_conditions import checked,CONDITIONS,CLAIMS,span
from atlas_lexicon import lexicon
from atlas_review3 import stored,REVIEW
from atlas_scope import source_index,SCOPE
import atlas_predicates as P
import atlas_results as T
import atlas_resolutions as R
import atlas_rulebook as D
import atlas_branchbook as B
import atlas_timing as A

SPECIAL='0406055783efd3b44b1fcf047bbf8c27bc1a545531b9b3717726a891303c7d6c'
TIME='0d7ed855afcb76f46ece43d2bbf38dfff61c6d882eef8f8390c1143ad5458770'
FURTHER='ab73902aaa4a745321f42e49f7168d3a7465f7d4df5f2b411c203c089270633c'
PARENTS=[PACKAGE,IDENTITIES,CONDITIONS,CLAIMS,REVIEW,SCOPE,P.PREDICATES,T.CELLS,R.RESOLUTIONS,
         D.RULEBOOK,B.BRANCHBOOK,B.DICE,SPECIAL,A.PARENT,TIME,D.ASSIGNMENTS,FURTHER]
OWNERS=dict(condition='story',dependency='source',table='rule',revelation='story',outcome='story',delayed='story')

def build():
    records,*_=D.inputs()
    inferred={D.key(r['kind'],r['id']) for r in records if r['basis']=='inferred'}
    original=g.read(g.SOURCE/'package.json')
    require(g.digest(g.SOURCE/'package.json')==PACKAGE)
    common=validate(original)
    units,layout,_=L.inputs()
    ids=graph();sites=ids['records']['sites']
    base=checked();more=P.verified();cells=T.read();extras=R.verified();local=D.verified()
    cast=trusted('actor-specials-v1',SPECIAL)
    book=B.read();review=stored();maps=source_index()
    claims=trusted('atlas-claims',CLAIMS)
    timing=D.bound('timing',TIME);obligations=A.source();assignments=D.bound('assignments',D.ASSIGNMENTS)
    revision=layout['revision']
    for child in [ids,base,more,cells,extras,local,cast,book,review,maps,claims,timing,obligations,assignments]:
        require(child['revision']==revision and not child.get('permissions'))
    required={k for k,v in common['units'].items() if v['status']=='reviewed'}
    require(required<=units.keys() and set(sites)==units.keys() and len(units)==237)
    census={n:set(q['units']) for n,q in enumerate(review['groups'])}
    require({frozenset(q['review']) for q in layout['groups'] if q['review']}==set(map(frozenset,census.values())))
    require(len(census)==len(book['scopes'])==25 and len(common['units'])==258)
    membership={k:group for group,section in census.items() for k in section}
    require(set(membership)==set(units) and sum(map(len,census.values()))==len(units))
    for _,data in book['scopes'].items():
        page_ids=set(data['units'])
        require(page_ids and page_ids==census[membership[next(iter(page_ids))]])
    out={str(i):dict(units={},records=[],issues=[]) for i in census}
    for k,v in sites.items():
        require(v['source']==units[k]['pin'] and v['group']==membership[k])
        out[str(membership[k])]['units'][k]=dict(pin=v['source'],reviewed=k in required)
    def add(k,who,kind,label,evidence,state,reason=None,links=None):
        require(k in membership and who in ROLES)
        batch=out[str(membership[k])]
        token=g.checksum([kind,k,label])
        entry=dict(id=token,unit=k,role=who,kind=kind,state=state,source=g.checksum(evidence))
        if links:entry['links']=links
        batch['records'].append(entry)
        if reason:
            batch['issues'].append(dict(entry=token,owner=who,reason=reason,identity=g.checksum([token,reason,entry['source']])))
        return token
    for k,row in review['pages'].items():
        if row['imageOnly']:add(k,'source','image',k,row['imageEvidence'],'withheld','transcription')
        for i,r in enumerate(row['headings']):
            if r['status']=='hold':add(k,'source','heading',i,r,'withheld','heading')
        for i,r in enumerate(row['exceptions']):add(k,'source','token',i,r,'withheld','optical-token')
    for i,entity in ids['records']['entries'].items():
        who={'item':'story','npc':'encounter','encounter':'encounter','place':'map',
             'rule':'rule','feature':'rule','route':'map','event':'story','faction':'story','quest':'story'}.get(entity['kind'],'source')
        k=entity['citations'][0]['unit']
        require(k in required and all(q['unit'] in required for q in entity['citations']))
        for target in entity['uses']:require(i in ids['records']['entries'][target]['usedBy'])
        if i in inferred:
            add(k,who,'declaration',i,entity,'withheld','inferred-'+entity['kind'])
        else:
            record=local['rules'].get(i,local['items'].get(i))
            issue=None
            if record:
                if record['issues']:issue='source-dispute'
                elif record.get('status') in ('competing','unmatched','predicate-only'):issue=record['status']
                elif record.get('scope')=='withheld':issue='unconfirmed-transfer'
            add(k,who,'declaration',i,[entity,record],'reference',issue)
    for name,view in [('approved',maps['approved']),('holds',maps['holds'])]:
        for tag,claim in view.items():
            add(claim['unit'],'map','figure',tag,claim,'reference' if name=='approved' else 'withheld',claim.get('reason'))
    for name,place in assignments['places'].items():
        add(place['unit'],'map','association',name,place,'reference')
    for name,claim in assignments['associations'].items():
        who='encounter' if claim['kind'] in ('npc','encounter') else 'rule' if claim['kind']=='rule' else 'story'
        add(claim['shared'][0],who,'assignment',name,claim,'reference','unbound-activation')
    # Exact forward and reverse rows. Even a matching pair carries no access.
    edges={}
    for e in ids['links']:
        i=e['id'];k=e['source'];dest=e['destination'];target=ids['anchors'][e['target']]
        require(target['unit']==dest and target['usedBy'].count(i)==1 and i not in edges)
        require(e['groups']==[membership[k],membership[dest]])
        label=g.checksum([i,e['basis']])
        src=add(k,'source','outbound',label,e,'reference','position' if e['state']=='hold' else None)
        end=add(dest,'source','inbound',label,e,'reference')
        edges[i]=[src,end]
    require(len(edges)==sum(len(v['usedBy']) for v in ids['anchors'].values()))
    for e in ids['held']:
        add(e['unit'],'source','outbound',e['id'],e,'withheld',e['reason'])
    predicates={i:r for r in more['added'].values() for i in r['ids']}
    dependencies={d['id']:d for d in ids['dependencies']}
    index=lexicon(units,layout)
    by_actor={}
    for m in claims['markers']:
        i=m['id'];k=m['unit'];kind=m['kind'];owner=OWNERS[kind]
        obj=None;reason=None
        if kind=='condition':
            if i in base['rows']:
                obj=[base['rows'][i],more['overrides'].get(i)]
                if obj[0]['unlinked']:reason='reference'
            elif i in predicates:obj=predicates[i]
            else:reason=more['held'][i]['reason']
        elif kind=='dependency':
            ref=dependencies.pop(i);require(ref['unit']==k)
            if ref['status']=='linked':
                obj=ids['anchors'][ref['target']]
                require(i in obj['markers'] and obj['unit'] in sites)
            else:reason='unresolved-destination'
        elif kind=='revelation' and len(m['related'])==1:
            # Recipients come from a separately reviewed decision, never
            # from the existence of a marker, flag or object name.
            name,=m['related']
            evidence=span(review['pages'][k],index[k],units[k]['text'],*m['span'])
            q=book['rows'][name]
            require(q['unit']==k)
            success=q['branches'][1]
            reason='recipient-or-condition'
            if evidence and success['type']=='memory':
                require(success['audience'] in ('present','actor'))
                by_actor[i]=dict(decision=name,proof=evidence,record=q['record'],audience=success['audience'],
                                 claim=success['claim'],unit=k)
                obj=by_actor[i]
                reason='confirmed-witness-only'
        else:
            reason={'revelation':'recipient-or-condition','delayed':'activation','outcome':'result-scope','table':'table-binding'}[kind]
        add(k,owner,'cue-'+kind,i,[m,obj],'comparison' if obj else 'withheld',reason)
    require(not dependencies)
    for q in claims['extras']:
        add(q['unit'],'rule','extra',q['id'],q,'comparison' if q['options'] else 'withheld',
            'threshold-only' if q['options'] else 'unverified-threshold')
    for page in trusted('atlas-tables',T.TABLES)['sections']:
        for q in page['dice']:
            if q['state']!='intervals':
                add(page['unit'],'rule','die-mention',q['index'],q,'withheld','unknown-grid')
    for i,d in cells['tables'].items():
        for j,cell in enumerate(d['rows']):
            reason='cell-alignment' if cell['problems'] else 'row-effect'
            add(d['unit'],'rule','cell',[i,j],cell,'comparison' if cell['result'] else 'withheld',reason)
    special={v['decision']:v for v in cast['cases']}
    require(len(special)==4 and len(special.keys()&extras['branches'].keys())==2)
    for i,q in book['rows'].items():
        extra=extras['branches'].get(i);actor=special.get(i)
        if actor:require(actor['unit']==q['unit'] and actor['record']==q['record'])
        ready=q['formula'] or extra or actor
        reason='unresolved-save' if q['saving'] and not ready else None
        add(q['unit'],'rule','decision',i,[q,extra,actor],'comparison',reason)
        if actor:add(q['unit'],'encounter','profile',i,actor,'comparison')
        if any(x['type']=='unspecified' for x in q['branches']):
            add(q['unit'],'story','unwritten',i,q['branches'],'withheld','unwritten-branch')
    supplement=trusted('outcome-time-review',FURTHER)
    require(supplement['revision']==revision and not supplement['permissions'] and
            supplement['parent']==TIME and supplement['base']==A.PARENT and
            set(supplement['rows'])==set(timing['held']))
    for q in obligations['times']:
        i=q['id'];entry=timing['approved'].get(i)
        later=supplement['rows'].get(i)
        if later:require(later['unit']==q['unit'] and later['source']==g.checksum(q))
        ready=q['amount'] or entry or later['kind']!='held'
        issue='activation' if ready else 'timing-'+later['reason']
        add(q['unit'],'story','timing',i,[q,entry,later],'comparison' if ready else 'withheld',issue)
    for batch in out.values():
        require(len(batch['records'])==len({e['id'] for e in batch['records']}))
        batch['records'].sort(key=lambda e:e['id']);batch['issues'].sort(key=lambda e:e['entry'])
    return dict(format='authoring-bundle.1',authority='authoring-only',revision=revision,parents=PARENTS,
                permissions=[],groups=out,edges=edges,recipients=by_actor)

class Curator:
    """Reference tokens are bound to one role, issuing edition and group."""
    def __init__(self,revision):
        data=verified()
        require(revision==data['revision'] and data['parents']==PARENTS and not data['permissions'])
        self.revision=revision
        self._groups=data['groups']
        self._at={item['id']:int(n) for n,v in self._groups.items() for item in v['records']}
        self._edges={}
        for a,b in data['edges'].values():
            require(a not in self._edges and b not in self._edges and a!=b)
            self._edges[a]=b
            self._edges[b]=a

    def __view(self,role,group):
        require(type(role) is str and role in ROLES and type(group) is int and str(group) in self._groups)
        batch=self._groups[str(group)]
        issues={v['entry']:v for v in batch['issues']}
        scope=[BUNDLE,self.revision,role,group]
        def marker(t):return g.checksum([*scope,t])
        for record in batch['records']:
            if role!='source' and record['role']!=role:continue
            ident=record['id'];k=record['unit']
            leaf=dict(token=marker(ident),kind=record['kind'],state=record['state'],
                      citation=marker([k,batch['units'][k],record['source']]),owner=record['role'])
            if ident in issues:
                leaf.update(reason=issues[ident]['reason'],issue=marker(issues[ident]['identity']))
            if ident in self._edges:
                dest=self._edges[ident]
                target=self._at[dest]
                leaf.update(peer=g.checksum([BUNDLE,self.revision,role,target,dest]),group=target)
            yield leaf,record

    def export(self,role,group):
        records=[row for row,_ in self.__view(role,group)]
        return g.encode(dict(format='editor-view.1',basis=BUNDLE,revision=self.revision,role=role,
                 group=group,authority='reference-only',permissions=[],records=records))

    def import_view(self,raw,role,group):
        require(type(raw) is bytes and 0<len(raw)<4000000 and raw==self.export(role,group))
        return json.loads(raw,object_pairs_hook=g.src.unique)

    def cite(self,role,group,receipt):
        # Internal role-scoped lookup. Return a proof, never document prose,
        # display text, a record name or raw identifiers for another reader.
        require(type(receipt) is dict and receipt.get('state') in ('comparison','reference'))
        matches=[item for issue,item in self.__view(role,group) if issue['token']==receipt.get('token')
                 and g.encode(receipt)==g.encode(issue)]
        require(len(matches)==1)
        entry,=matches
        return dict(kind=entry['kind'],proof=g.checksum([BUNDLE,role,group,entry]),permissions=[])

BUNDLE='8744b743faea2a6f28f4be35a4feb1b4d10e297ad4a3a3cb4e02639c71a7cf9d'

def verified():
    return D.bound('bundle',BUNDLE)
