"""Private editor joins. No view can turn a source issue into a play grant."""
from copy import deepcopy
import atlas_wrapped as W
import atlas_verdict as V
from atlas import g,require,trusted

PARENTS=[W.D.B.BUNDLE,W.D.ADDENDUM,W.WRAPPED,V.outcomes.PIN,V.VERDICT]


def joins():
    """Reproducible in-memory index. Only an opaque ticket leaves the editor."""
    prior=V.outcomes.verified()
    supplement=V.verified()
    source=trusted('outcome-sources',V.outcomes.SOURCE)
    original=W.D.B.verified()
    claims={m['id']:m for m in source['markers'] if m['kind']=='outcome'}
    rev=original['revision']
    require(rev==source['revision']==prior['revision']==supplement['revision']==W.verified()['revision'])
    require(not prior['approvedEndings'] and not supplement['approvedEndings'])
    groups={u:int(n) for n,q in original['groups'].items() for u in q['units']}
    bindings=set()
    entries={}
    for case in prior['verdicts']:
        i=case['id'];m=claims.pop(i);unit=m['unit'];group=groups[unit]
        require(g.checksum(m)==case['review'] and not case['permissions'])
        k=g.checksum(['cue-outcome',unit,i])
        cue,=[r for r in original['groups'][str(group)]['records'] if r['id']==k]
        require(cue['state']=='withheld' and cue['role']=='story')
        binding=case['binding'];extra=supplement['rows'].get(i)
        require(bool(binding)!=bool(extra))
        if extra:
            require(extra['group']==group and extra['story']==k and extra['source']==g.checksum(case))
            require(extra['passes']==(case['direction']=='pass'))
            lane=extra['mode']
            decision=extra.get('decision')
        else:
            lane='repeat' if binding['stage']=='repeat' else 'regional'
            decision=binding['decision']
        tag=(lane,decision or extra['entry'],case['direction'])
        require(tag not in bindings)
        bindings.add(tag)
        views={}
        for role in ('source','story'):
            scope=[W.D.B.BUNDLE,rev,role,group]
            token=g.checksum([*scope,k])
            views[role]=dict(token=token,comparison=g.checksum([PARENTS,scope,token,case,extra]),
                             permissions=[],authority='comparison-only')
        entries[i]=dict(group=group,lane=lane,views=views,passes=case['direction']=='pass',
                        decision=decision,extended=bool(extra))
    require(not claims and len(bindings)==25)
    return dict(entries=entries,parents=PARENTS,revision=rev,permissions=[],authority='comparison-only')


INDEX='1304d3cf3498bb23f7c932e0ef21757da0a5cd00767a0fc3fe9f664a638f96c6'


class Reader:
    def __init__(self,revision):
        self._index=joins()
        require(g.checksum(self._index)==INDEX and self._index['revision']==revision)
        self._original=W.D.B.Curator(revision)
        self._wrapped=W.Reader(revision)
        self.revision=revision

    def bind(self,role,group,base,changes):
        view=self._original.import_view(base,role,group)
        wrapped=self._wrapped.bind(role,group,base,changes)
        offers=[];links={}
        if role in ('story','source'):
            prior={r['token']:r for r in view['records'] if r['kind']=='cue-outcome'}
            for row in self._index['entries'].values():
                if row['group']!=group:continue
                ticket=row['views'][role]
                entry=prior.pop(ticket['token'])
                require(entry['state']=='withheld' and entry['owner']=='story' and entry['reason']=='result-scope')
                offers.append(ticket)
            require(not prior)
            scope=[W.D.B.BUNDLE,self.revision,role,group]
            conditions={t:o for o in wrapped.offers() for t in o['entries']}
            for r in V.outcomes.verified()['records']:
                if r['group']!=group or not r['held']:continue
                # Only previously unparsed conditions may supply a new term.
                # A repaired antecedent cannot override an earlier scope.
                for old in r['held']:
                    key=g.checksum(['cue-condition',r['unit'],old['id']])
                    t=g.checksum([*scope,key])
                    if t not in conditions:continue
                    gate=conditions[t]
                    require(len(r['held'])==1 and not r['gates'] and gate['entries']==[t])
                    require(not r['eligibility'] and not r['priority'] and not r['permissions'])
                    owner=V.outcomes.Review('editor',self.revision,group)
                    earlier=owner.offer(r['id'])
                    require(not earlier['gates'])
                    check=g.checksum([INDEX,scope,r,gate])
                    require(check not in links)
                    terms=[g.checksum([check,n]) for n in gate['terms']]
                    ticket=dict(comparison=check,terms=terms,permissions=[])
                    links[check]=(ticket,gate,owner,earlier)
        return Edition(offers,wrapped,links)


class Edition:
    def __init__(self,offers,wrapped,links):
        self._offers=offers
        self._wrapped=wrapped
        self._links=links

    def verdicts(self):
        return deepcopy(self._offers)

    def gates(self):
        return [deepcopy(z[0]) for z in self._links.values()]

    def compare(self,ticket,terms):
        require(type(ticket) is dict and type(ticket.get('comparison')) is str and ticket['comparison'] in self._links)
        expected,gate,owner,original=self._links[ticket['comparison']]
        require(g.encode(ticket)==g.encode(expected) and type(terms) is dict and set(terms)==set(expected['terms']))
        values={m:terms[t] for m,t in zip(gate['terms'],expected['terms'],strict=True)}
        outcome=owner.compare(original,{})
        require(outcome['unparsed']==1 and not outcome['terminal'] and not outcome['permissions'])
        answer=self._wrapped.decide(gate,values)
        require(not answer['permissions'])
        return dict(scope=outcome['status'],status=answer['status'],terminal=False,permissions=[],
                    comparison=g.checksum([ticket,outcome['reference'],answer]) if answer['comparison'] else None)
