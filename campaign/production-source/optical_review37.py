"""Reconcile bounded clause comparisons with their original, private source receipts."""
from collections import Counter
from copy import deepcopy
from atlas import g,require
from atlas_rulebook import bound
import decision_context37 as C
import delayed_context37 as D
import intro_witness37 as W

R=C.R
DIGEST='8731ca26dcc60b68aed305dd456ce57d6a459121638eb593f73fe6fc24792279'
PARENTS=[R.EDITION,C.DIGEST,DIGEST,D.DIGEST,W.DIGEST]
EDITION=g.checksum(['optical-review.1',PARENTS])
NEED={'reading-order':'continuous-run','word-evidence':'visible-words','damaged-fragment':'complete-text',
      'second-reader':'independent-agreement','antecedent':'prior-branch','shared-condition':'peer-binding',
      'incomplete-claim':'complete-proposition','reference':'unique-destination','clause-scope':'operator-scope',
      'decision-dispute':'compatible-readings','mixed-heading':'title-boundary'}

def verified():
    return bound('optical-cuts37',DIGEST)

def decide(mode,v):
    """The outputs distinguish prerequisites, alternatives and separate statements."""
    require(type(v) is list and all(x is None or type(x) is bool for x in v))
    if mode=='instruction':return [R.decide('trigger',v)]
    if mode=='modifier':
        return [{'inspect':'modifier-only','unwritten':'suppressed','pending':'pending'}[R.decide('positive',v)]]
    if mode=='necessary-else':
        return [{'excluded':'alternative-review','other-requirements':'other-requirements',
                 'pending':'pending'}[R.decide('necessary',v)]]
    if mode in ('independent','qualified','qualified-necessary'):
        require(len(v)==2)
        first=R.decide('positive',v[:1])
        if mode=='independent':second=R.decide('positive',v[1:])
        elif mode=='qualified':second=R.decide('all',v)
        else:second=first if v[0] is not True else R.decide('necessary',v[1:])
        return [first,second]
    if mode=='necessary-exclusion':
        require(len(v)==2)
        return ['excluded' if v[0] is False or v[1] is True else 'pending' if None in v else 'other-requirements']
    if mode in ('necessary-any','either-until'):
        require(len(v)==(2 if mode=='necessary-any' else 3))
        any_of=True if True in v[:2] else None if None in v[:2] else False
        return [R.decide('necessary',[any_of]) if len(v)==2 else R.decide('while',[any_of,v[2]])]
    return [R.decide(mode,v)]

class Reader:
    def __init__(self,rev):
        self._parent=R.Editor(rev);self._rev=rev
        self._groups=R.J.E.B.verified()['groups']
        self._compared=R.J.E.verified()['groups']
        self._cuts=verified();self._cases=C.verified()
        self._timing=D.verified();self._intro=W.verified()
        require(all(d['revision']==rev and not d['permissions'] for d in
                    [self._cuts,self._cases,self._timing,self._intro]))
        require(self._cuts['inputs'][:2]==[C.DIGEST,R.EDITION] and
                self._cases['inputs'][4]==R.EDITION and self._timing['inputs']==D.INPUTS and
                self._intro['inputs']==W.INPUTS)
        self._joined=C.join()
        self._decisions={entry:g.checksum([C.DIGEST,x]) for x in self._joined.values()for entry in x['entries']}
        require(self._decisions.keys()==self._cases['rows'].keys())
        self._group_rows={k:{} for k in self._groups}
        older=R.additional()['held']
        for sid,row in self._cuts['rows'].items():
            require(row['markers']==sorted(older[sid]['prior']) and row['group']==older[sid]['group'])
            require(not row['permissions'] and row['use']=='review-only')
            self._group_rows[str(row['group'])][sid]=row
        require(self._cuts['rows'].keys()=={k for k,r in older.items() if not self._decisions.keys()&r['prior'].keys()})

    def bind(self,raw,role,group):
        require(type(role) is str and role=='source' and type(group) is int)
        source=self._parent.restore(raw,role,group)
        require(source['edition']==R.EDITION and not source['permissions'] and source['authority']=='reference-only')
        address=[R.J.E.B.BUNDLE,self._rev,role,group]
        by={item['token']:item for item in source['issues']}
        records=self._groups[str(group)]['records']
        table={};ticketbook={}
        for r in records:
            k=r['id'];t=g.checksum([*address,k])
            if t not in by:continue
            item=by.pop(t)
            require(item['owner']==r['role'] and item['state']==r['state'] and not item['permissions'])
            decision=self._decisions.get(k);other=None
            if decision:require(r['kind']=='cue-condition' and self._cases['rows'][k]['group']==group)
            if k in self._intro['cues']:
                require(r['kind']=='cue-revelation' and group==self._intro['group'])
                other=g.checksum([W.DIGEST,self._intro['cues'][k]])
            if k in self._timing['rows']:
                require(r['kind']=='cue-delayed' and group==self._timing['rows'][k]['group'])
                other=g.checksum([D.DIGEST,self._timing['rows'][k]])
            table[k]=dict(token=t,kind=r['kind'],source=r['source'],owner=r['role'],unit=r['unit'],state=r['state'],
                          receipt=item['receipt'],earlier=item['evidence'],decision=decision,related=other,
                          comparison=None,need=None,permissions=[])
        require(not by)
        for sid,r in self._group_rows[str(group)].items():
            entries=[table[k] for k in r['markers']]
            require(all(x['unit']==r['unit'] and x['kind']=='cue-condition' and x['state']=='withheld'
                        and not any(x[z]for z in ('earlier','decision','comparison','need'))for x in entries))
            companion=None
            if 'companion' in r:
                k=r['companion']['entry'];old=self._compared[str(group)]['issues'][k]
                require(g.checksum(old)==r['companion']['receipt'] and table[k]['unit']==r['unit'])
                require([e['reading']for e in old['comparisons']]==['qualification'])
                companion=table[k]['token']
            proof=g.checksum([EDITION,address,source['parent'],sid,r,[x['receipt']for x in entries],companion])
            if r['status']=='bounded':
                require(not r['cross'] and r['alignment'] and len(r['cues'])==len(entries)+bool(companion))
                ticketbook[proof]=dict(proof=proof,mode=r['mode'],entries=[x['token']for x in entries],
                    companion=companion,terms=[g.checksum([proof,i,p['pin']])for i,p in enumerate(r['terms'])],
                    parts=[g.checksum([proof,'part',i,p['pin']])for i,p in enumerate(r['parts'])],permissions=[])
                for entry in entries:entry['comparison']=proof
            else:
                for entry in entries:entry['need']=dict(reason=NEED[r['status']],receipt=proof)
        totals=Counter()
        for row in table.values():
            evidence=bool(row['earlier'] or row['comparison'] or row['decision'])
            open_issue=row['state']=='withheld' and not evidence
            if row['kind']=='cue-condition':require(open_issue==bool(row['need']))
            totals['issues']+=1;totals['supplemented']+=evidence
            totals['without']+=open_issue;totals['unchanged']+=row['state']!='withheld' and not evidence
            totals['related']+=bool(row['related']);totals['heldConditions']+=bool(row['need'])
        return Cases(ticketbook,dict(format='source-balance.1',edition=EDITION,address=address,
                     original=source['original'],parent=g.checksum(source),issues=table,counts=dict(totals),
                     authority='comparison-only',writer=None,permissions=[]))

    def balance(self):
        groups={}
        for k in self._groups:
            n=int(k);raw=self._parent.export('source',n)
            groups[k]=self.bind(raw,'source',n).report()
        return dict(format='source-groups.1',revision=self._rev,inputs=PARENTS,groups=groups,permissions=[])

class Cases:
    def __init__(self,tickets,report):
        self._tickets=tickets;self._report=report
    def offers(self):return deepcopy(list(self._tickets.values()))
    def report(self):return deepcopy(self._report)
    def compare(self,ticket,facts):
        require(type(ticket) is dict and type(ticket.get('proof')) is str and ticket['proof'] in self._tickets)
        saved=self._tickets[ticket['proof']]
        require(g.encode(ticket)==g.encode(saved) and type(facts) is dict and set(facts)==set(saved['terms']))
        v=[facts[k] for k in saved['terms']]
        states=decide(saved['mode'],v)
        return dict(status=states,receipt=g.checksum([saved,v,states]),effect=None,activation=None,eligibility=None,
                    permissions=[],writer=None)

BALANCE='6499715cf3ec9b6fe7b5954d61610950cbc28749c76d8ee8210e09c5ae62677e'
def balance(revision):
    d=bound('source-balance37',BALANCE)
    require(d['revision']==revision and d['inputs']==PARENTS and not d['permissions'])
    return d
