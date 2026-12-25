"""Restricted comparisons. A local expiry is never a conclusion to a play."""
from copy import deepcopy
import re
import word_review38 as W
import outcome_review35 as H
from atlas import g,require
from atlas_rulebook import bound

DIGEST='ad398209799e4e26e2c5bd5cdfb442d7df2a314179edd4de2a1cbff326d879df'
SOURCES=[H.DIGEST,H.O.PIN,H.O.SOURCE,W.O.D.DIGEST,W.CASES,W.O.BALANCE,W.A.PROFILE,W.A.A.PIN]
SIZES={'repeat-or-expiry':3,'named-expiries':2,'predicate-only':2,'expiry-only':1}

def verified():
    d=bound('ending-cases38',DIGEST)
    require(d['inputs'][:-1]==SOURCES and d['authority']=='source-only' and not d['permissions']
            and d['activation'] is None and not d['conclusions'])
    return d

class Review:
    def __init__(self,revision):
        d=verified();self._parent=W.O.R.Editor(revision)
        self._balance=W.O.balance(revision);self._rows=d['rows']
        current=W.Supplement(revision).pending()['conditions']
        old={r['id']:r for r in H.O.verified()['records']}
        require(d['revision']==revision)
        self._left=deepcopy(current)
        for k,r in self._rows.items():
            require(r['basis']==g.checksum(old[k]) and not r['permissions'] and r['effect'] is None and r['eligibility'] is None)
            i=str(r['group'])
            require([g.checksum(current[i][key]) for key in r['markers']]==r['refs'])
            if r['complete']:
                require(r['mode']=='repeat-or-expiry')
                for key in r['markers']:self._left[i].pop(key)

    def outstanding(self):return deepcopy(self._left)

    def bind(self,raw,role,group,head):
        require(role=='source' and type(group) is int and type(head) is str and re.fullmatch('[0-9a-f]{64}',head))
        src=self._parent.restore(raw,role,group)
        ledger=self._balance['groups'][str(group)]
        require(ledger['parent']==g.checksum(src))
        rows={}
        for k,r in self._rows.items():
            if r['group']!=group:continue
            entries=[ledger['issues'][v]for v in r['markers']]
            require(all(v['state']=='withheld' and v['kind']=='cue-condition' and not v['permissions'] for v in entries))
            ticket=g.checksum([DIGEST,role,group,head,ledger['parent'],k,r,entries])
            rows[ticket]=(dict(ticket=ticket,mode=r['mode'],complete=r['complete'],
                              terms=[g.checksum([ticket,i])for i in range(SIZES[r['mode']])],
                              permissions=[]),r)
        return Comparison(head,rows)

class Comparison:
    def __init__(self,head,rows):
        self._rows=rows;self._head=head
    def offers(self):return deepcopy([offer for offer,_ in self._rows.values()])
    def compare(self,head,offer,facts,observation=None):
        require(type(head) is str and head==self._head and type(offer)is dict
                and type(offer.get('ticket')) is str and offer['ticket'] in self._rows)
        ticket,r=self._rows[offer['ticket']]
        require(g.encode(ticket)==g.encode(offer) and type(facts)is dict and set(ticket['terms'])==set(facts))
        v=[facts[key]for key in ticket['terms']]
        require(all(type(x)is bool or x is None for x in v))
        mode=r['mode']
        if mode=='repeat-or-expiry':
            require(type(observation)is dict and set(observation)=={'elapsed','observed','answer'})
            seconds=observation['elapsed'];observed=observation['observed'];answer=observation['answer']
            require(seconds is None or type(seconds)is int and 0<=seconds<2**53)
            require(observed is None or type(observed)is bool)
            require(answer is None or observed is True and type(answer)is str and answer in ('pass','fail','decline'))
            elapsed=None if seconds is None else seconds>=r['ticks']
            success=False if observed is False else None if answer is None else answer=='pass'
            # No priority is inferred among co-occurring stops. The underlying
            # comparison has no access to a writer, save result or clock grant.
            flags=[success,elapsed,*v]
            status='stop-reference' if any(flags) else 'pending' if None in flags else 'continuation-reference'
        else:
            require(observation is None)
            if mode=='predicate-only':
                status='inapplicable' if False in v else 'pending' if None in v else 'predicate-reference'
            else:
                # The missing duration or activation condition is never supplied by default.
                status='stop-reference' if any(v) else 'pending' if None in v else 'incomplete'
        return dict(status=status,receipt=g.checksum([ticket,v,observation,status]),eligibility=None,
            priority=None,activation=None,writer=None,ending=None,permissions=[],audience=[])
