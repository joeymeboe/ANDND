"""Add bounded source comparisons to the five current private reader views."""
from copy import deepcopy
import json
import atlas_extensions as T
import intro_links as I
from atlas import g,require,trusted
from atlas_rulebook import bound

J=T.J
FOLLOWUP='535d8c77a7dcb8c97a7293d56ed61d5771387295e6f622c32b37779e8ebca969'
PARENTS=[J.CURRENT,T.QUOTES,T.DIGEST,FOLLOWUP,I.DIGEST]
EDITION=g.checksum(['source.3',PARENTS])

def additional():
    return bound('scope-followup36',FOLLOWUP)

def decide(mode,v):
    require(type(v) is list and all(x is None or type(x) is bool for x in v))
    if mode=='lexical':
        require(not v)
        return 'no-branch'
    if mode=='fallback':
        require(len(v)==1)
        return 'pending' if v[0] is None else 'primary' if v[0] else 'alternative-review'
    if mode=='while-any':
        require(len(v)==3)
        if v[0] is not True:return 'pending' if v[0] is None else 'unwritten'
        state=T.decide('expiry-any',v[1:])
        return 'inspect' if state=='continuing' else state
    return T.decide(mode,v)

class Editor:
    def __init__(self,revision):
        self._parent=J.Editor(revision)
        self._cache={};self._rev=revision
        q=bound('quoted-terms',T.QUOTES);old=T.verified();new=additional();links=I.verified()
        marks={m['id']:m for m in trusted('atlas-claims',I.P.CLAIMS)['markers']}
        require(all(d['revision']==revision and not d['permissions'] for d in [q,old,new,links]))
        require(q['inputs'][0]==J.CURRENT and old['inputs'][:2]==[J.CURRENT,T.QUOTES]
                and new['inputs']==[T.DIGEST,*old['inputs']])
        require(set(new['rows']).isdisjoint(new['held']) and new['rows'].keys()|new['held'].keys()==old['held'].keys())
        require(all(r['prior']==old['held'][key]['prior'] for key,r in (new['rows']|new['held']).items()))
        self._by={int(k):[] for k in J.verified()['groups']}
        held_checks=set(J.E.D.F.verified()['held'])
        seen=set()
        for digest,doc in ((T.QUOTES,q),(T.DIGEST,old),(FOLLOWUP,new)):
            for sid,r in doc['rows'].items():
                ids=[r['previous']] if digest==T.QUOTES else sorted(r['prior'])
                require(not r.get("permissions") and seen.isdisjoint(ids));seen.update(ids)
                mode=r['operators'][0] if digest==T.QUOTES else r['mode']
                scope=('lexical' if mode=='lexical' else 'modifier-only' if held_checks.intersection(r.get('checks',[]))
                       else 'condition-only' if r['consequence'].get('missing') else 'scoped-clause')
                self._by[r['group']].append((ids,'story',scope,mode,g.checksum([digest,sid,r]),r['terms']))
        for mid,row in links['dependencies'].items():
            if not row['citation']:continue
            cue=marks[mid];ref=links['references'][row['citation']]
            require(cue['kind']=='dependency' and ref['heading'] and not ref['permissions'] and not row['permissions'])
            k=g.checksum(['cue-dependency',cue['unit'],mid])
            require(k not in seen);seen.add(k)
            self._by[links['group']].append(([k],'source','local-reference',None,g.checksum([I.DIGEST,mid,row,ref]),[]))

    def export(self,role,group):
        require(type(role) is str and role in J.E.B.ROLES and type(group) is int and group in self._by)
        if (role,group) in self._cache:return self._cache[role,group]
        previous=self._parent.export(role,group)
        view=json.loads(previous,object_pairs_hook=g.src.unique)
        address=[J.E.B.BUNDLE,self._rev,role,group]
        by={r['token']:r for r in view['issues']}
        tickets=[]
        # All new evidence belongs to the source role only. No inherited
        # ability to reveal a condition, list a destination or activate it.
        if role=='source':
            for ids,owner,scope,mode,claim,terms in self._by[group]:
                tokens=[g.checksum([*address,i]) for i in ids]
                rows=[by.pop(t) for t in tokens]
                require(all(r['owner']==owner and r['state']=='withheld' and not r['permissions'] for r in rows))
                require(all(e['reading']=='first-subject-only' for r in rows for e in r['evidence']))
                proof=g.checksum([EDITION,address,rows,scope,claim])
                for r in rows:
                    r['evidence'].append(dict(reading=scope,proof=g.checksum([proof,r['token']])))
                if mode:
                    terms=[g.checksum([proof,i,t['pin']]) for i,t in enumerate(terms)]
                    tickets.append(dict(proof=proof,terms=terms,mode=mode,scope=scope,entries=tokens,permissions=[]))
        for r in view['issues']:r['receipt']=g.checksum([EDITION,address,r])
        view.update(format='restricted-edition.3',edition=EDITION,parent=g.checksum(json.loads(previous)),clauses=tickets)
        data=g.encode(view)
        self._cache[role,group]=data
        return data

    def restore(self,raw,role,group):
        require(type(raw) is bytes and 0<len(raw)<8000000 and raw==self.export(role,group))
        return json.loads(raw,object_pairs_hook=g.src.unique)

    def bind(self,raw,role,group):
        require(role=='source')
        return Clauses(self.restore(raw,role,group)['clauses'])

    def condition(self,raw,role,group,token):
        self.restore(raw,role,group)
        return self._parent.condition(self._parent.export(role,group),role,group,token)

    def cell(self,raw,role,group,token,face):
        self.restore(raw,role,group)
        return self._parent.cell(self._parent.export(role,group),role,group,token,face)

class Clauses:
    def __init__(self,rows):
        self._tickets={r['proof']:r for r in rows}
        require(len(self._tickets)==len(rows))
    def offers(self):
        return deepcopy(list(self._tickets.values()))
    def compare(self,ticket,facts):
        require(type(ticket) is dict and type(ticket.get('proof')) is str and ticket['proof'] in self._tickets)
        r=self._tickets[ticket['proof']]
        require(g.encode(ticket)==g.encode(r) and type(facts) is dict and set(facts)==set(r['terms']))
        states=[facts[k] for k in r['terms']]
        status=decide(r['mode'],states)
        return dict(status=status,scope=r['scope'],receipt=g.checksum([r,states,status]),
                    effect=None,permissions=[],activation=None)
