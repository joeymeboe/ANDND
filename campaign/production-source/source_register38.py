"""Source-role register. Reconcile separate reader revisions without broadening any grant."""
from copy import deepcopy
from collections import Counter
import re
import ending_review38 as E
import region_sources38 as R
from atlas import g,require
from atlas_rulebook import bound
W=E.W
O=W.O
DIGEST='67ea1fe5ff5af50f9d97bce6abce9ab97d5b6a0fc6054003f3b35644ca4a0732'
INPUTS=[O.BALANCE,W.DIGEST,W.CASES,E.DIGEST,R.DIGEST,DIGEST]
EDITION=g.checksum(['source-register.1',INPUTS])
def verified():
    d=bound('line-cases38b',DIGEST)
    require(d['inputs'][:3]==[E.DIGEST,W.CASES,O.DIGEST] and d['authority']=='source-only' and not d['permissions'])
    return d

def build():
    lines=verified();rev=lines['revision'];old=O.balance(rev);words=W.reviewed();ending=E.verified();regions=R.verified()
    require(all(x['revision']==rev and not x['permissions']for x in (old,words,ending,regions)))
    groups=deepcopy(old['groups']);current=E.Review(rev).outstanding()
    coverage=Counter()
    for key,group in groups.items():
        for i,row in group['issues'].items():
            if row['need']:row['originalHold']=row['need']
        group['originalParent']=O.BALANCE
    for digest,src in [(W.CASES,words),(E.DIGEST,ending),(DIGEST,lines)]:
        for key,case in src['rows'].items():
            n=str(case['group'])
            for token in case.get('entries',case.get('markers')):
                row=groups[n]['issues'][token]
                require(not row['permissions'] and row['need'] and row['state']=='withheld' and not row['comparison'])
                proof=g.checksum([digest,key,case,row['receipt']])
                if case.get('complete') is False:
                    row['partial']=proof;continue
                row['comparison']=proof;row['need']=None;row['edition']=digest
                if digest==DIGEST:current[n].pop(token)
                coverage[digest]+=1
    require([coverage[k]for k in (W.CASES,E.DIGEST,DIGEST)]==[8,2,20])
    for key,r in lines['deferred'].items():
        for token in r['markers']:
            row=groups[str(r['group'])]['issues'][token]
            require(row['need']['reason']=='continuous-run')
            row['review']=dict(reason=r['reason'],proof=g.checksum([DIGEST,key,r]))
    for key,group in groups.items():
        count=Counter()
        for i,row in group['issues'].items():
            fresh=bool(row['comparison'] or row['decision'] or row['earlier'])
            require((i in current[key])==bool(row['need']))
            require(not row['need'] or not fresh)
            count['issues']+=1;count['supplemented']+=fresh;count['heldConditions']+=bool(row['need'])
            count['without']+=not fresh and row['state']=='withheld'
            count['unchanged']+=not fresh and row['state']!='withheld'
            count['related']+=bool(row['related']);count['partial']+=bool(row.get('partial'))
            count['missingTargets']+=i in regions['open']
        require(count['without']>0)
        group.update(format='source-balance.2',counts=dict(count),edition=EDITION)
    return dict(format='source-register.1',inputs=INPUTS,revision=rev,groups=groups,authority='source-only',
                writer=None,permissions=[])

def decide(mode,v):
    require(type(v)is list and all(type(x)is bool or x is None for x in v))
    if mode=='two-qualifiers':
        require(len(v)==3)
        return [O.R.decide('positive',v[:1]),O.R.decide('all',v[:2]),O.R.decide('all',[v[0],v[2]])]
    if mode in ('quoted-expiry','historical'):
        state=O.R.decide('termination',v)
        # These are scoped descriptions. They cannot terminate a game state.
        return [mode+'-'+state]
    return O.decide(mode,v)

class Reader:
    def __init__(self,revision):
        self._prior=O.R.Editor(revision);self._register=register(revision);self._lines=verified()
    def bind(self,raw,role,group,head):
        require(role=='source' and type(group)is int and type(head)is str and re.fullmatch('[0-9a-f]{64}',head))
        src=self._prior.restore(raw,role,group)
        record=self._register['groups'][str(group)]
        require(record['parent']==g.checksum(src) and record['address'][2:]==[role,group])
        tickets={}
        for sid,r in self._lines['rows'].items():
            if r['group']!=group:continue
            entries=[record['issues'][k]for k in r['markers']]
            require(all(v['edition']==DIGEST and not v['need'] and v['state']=='withheld' for v in entries))
            proof=g.checksum([REGISTER,head,role,group,sid,r,entries])
            tickets[proof]=dict(proof=proof,terms=[g.checksum([proof,i,v['pin']])for i,v in enumerate(r['terms'])],
                    mode=r['mode'],entries=[v['token']for v in entries],permissions=[])
        return Bound(tickets,head,record)

class Bound:
    def __init__(self,tickets,head,record):
        self._data=tickets;self._head=head;self._record=record
    def offers(self):return deepcopy(list(self._data.values()))
    def export(self):
        return g.encode(dict(head=self._head,view=self._record,authority='source-only',permissions=[]))
    def restore(self,raw):
        require(type(raw)is bytes and raw==self.export())
        return deepcopy(self._record)
    def compare(self,head,ticket,facts):
        require(head==self._head and type(ticket)is dict and type(ticket.get('proof'))is str and ticket['proof']in self._data)
        x=self._data[ticket['proof']]
        require(g.encode(ticket)==g.encode(x) and type(facts)is dict and set(facts)==set(x['terms']))
        v=[facts[t]for t in x['terms']]
        status=decide(x['mode'],v)
        return dict(status=status,receipt=g.checksum([x,v,status]),permissions=[],writer=None,
                    effect=None,activation=None,eligibility=None,audience=[])

REGISTER='983d7a6987019ef222774d6b316f81e4bc8aba59912c4f0122fa0ee0a089b00d'
def register(revision):
    d=bound('source-register38',REGISTER)
    require(d['revision']==revision and d['inputs']==INPUTS and d['authority']=='source-only'
            and not d['permissions'] and d['writer'] is None)
    return d

SCANS='aee238456f110fde4ec6bdeaad15e77f290b709cf9e21a56046846d3d4415bf5'
LATEST=g.checksum([REGISTER,SCANS])
def scans():
    d=bound('line-scans38',SCANS)
    require(d['inputs'][:3]==[REGISTER,DIGEST,W.DIGEST] and not d['permissions'] and d['authority']=='source-only')
    return d

def current(revision):
    """Overlay the last physical readings while keeping every earlier receipt independently usable."""
    source=register(revision);extra=scans()
    require(extra['revision']==revision)
    source['format']='source-register.2';source['inputs']=[REGISTER,SCANS]
    for group in source['groups'].values():
        group['edition']=LATEST
    for sid,r in extra['rows'].items():
        group=source['groups'][str(r['group'])]
        entry=group['issues'][r['marker']]
        require(entry['need'] and entry['review']['reason']=='additional-word' and g.checksum(entry)==r['source'])
        require(entry['state']=='withheld' and not entry['permissions'] and not r['permissions'])
        entry.update(edition=SCANS,originalHold=entry['need'],need=None,comparison=g.checksum([SCANS,sid,r]))
        group['counts']['supplemented']+=1;group['counts']['heldConditions']-=1;group['counts']['without']-=1
    return source

class CurrentReader(Reader):
    """Preserve the original reader and its export shape for older consumers."""
    def __init__(self,revision):
        super().__init__(revision)
        self._register=current(revision)
        self._extra=scans()
    def bind(self,raw,role,group,head):
        previous=super().bind(raw,role,group,head)
        tickets={}
        for old in previous.offers():
            proof=g.checksum([LATEST,old])
            tickets[proof]=dict(old,proof=proof,terms=[g.checksum([proof,t])for t in old['terms']])
        record=self._register['groups'][str(group)]
        for sid,r in self._extra['rows'].items():
            if r['group']!=group:continue
            entry=record['issues'][r['marker']]
            proof=g.checksum([LATEST,head,role,group,sid,r,entry])
            tickets[proof]=dict(proof=proof,terms=[g.checksum([proof,i,v['pin']])for i,v in enumerate(r['terms'])],
                                mode=r['mode'],entries=[entry['token']],permissions=[])
        return Bound(tickets,head,record)
