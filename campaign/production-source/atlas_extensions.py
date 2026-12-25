"""Additional clause comparisons on exact original scoped tickets. Never a game writer."""
from atlas import g,require
from atlas_rulebook import bound
import atlas_current as J
from copy import deepcopy
from collections import defaultdict

QUOTES='6f33f46a241a72686a547524ce50566755a75a52669055a9866cad4971ff14aa'
NAME='condition-batches35'
MODES={'positive','exception','necessary','termination','any','expiry-any','all','while','except-if','trigger'}

def decide(mode,values):
    """Unknown facts never enable an action. A disjunction may have a proven witness."""
    require(mode in MODES and type(values) is list and all(v is None or type(v) is bool for v in values))
    require(len(values) in ((2,3) if mode in ('any','all','expiry-any') else (2,) if mode in ('while','except-if') else (1,)))
    if mode in ('any','expiry-any'):
        state=True if True in values else None if None in values else False
        return decide('termination' if mode=='expiry-any' else 'positive',[state])
    if mode=='all':
        return decide('positive',[False if False in values else None if None in values else True])
    if mode in ('while','except-if'):
        if values[0] is not True:return 'pending' if values[0] is None else 'unwritten'
        if values[1] is None:return 'pending'
        return ('expired' if mode=='while' else 'exception') if values[1] else 'inspect'
    if values[0] is None:return 'pending'
    return {'positive':('unwritten','inspect'),'exception':('inspect','exception'),
            'necessary':('excluded','other-requirements'),'termination':('continuing','expired'),
            'trigger':('unwritten','reading-trigger')}[mode][int(values[0])]

class Edition:
    def __init__(self,offers):
        self._rows=offers
    def offers(self):
        return [deepcopy(t) for t,r in self._rows.values()]
    def compare(self,ticket,values):
        require(type(ticket) is dict and type(ticket.get('proof')) is str and ticket['proof'] in self._rows)
        saved,r=self._rows[ticket['proof']]
        require(g.encode(saved)==g.encode(ticket) and type(values) is dict and set(values)==set(saved['terms']))
        status=decide(saved['mode'],[values[k] for k in saved['terms']])
        ref=g.checksum([saved,r['consequence']['pin']]) if status=='inspect' else None
        return dict(status=status,comparison=ref,permissions=[])

def verified():
    return bound(NAME,DIGEST)

class Reader:
    def __init__(self,revision):
        q=bound('quoted-terms',QUOTES);c=verified()
        require(q['revision']==revision==c['revision'] and c['inputs'][:2]==[J.CURRENT,QUOTES]
                and q['inputs'][0]==J.CURRENT and not q['permissions'] and not c['permissions'])
        self._parent=J.Editor(revision)
        self._by=defaultdict(list)
        self.revision=revision
        for digest,doc in ((QUOTES,q),(DIGEST,c)):
            for sid,r in doc['rows'].items():
                keys=[r['previous']] if digest==QUOTES else sorted(r['prior'])
                mode=r['operators'][0] if digest==QUOTES else r['mode']
                self._by[r['group']].append((digest,sid,r,keys,mode))
    def bind(self,raw,role,group):
        require(role=='source' and type(group) is int)
        parent=self._parent.restore(raw,role,group)
        require(parent['edition']==J.CURRENT and not parent['permissions'])
        issues={v['token']:v for v in parent['issues'] if v['state']=='withheld'}
        address=[J.E.B.BUNDLE,self.revision,role,group]
        data={}
        for digest,sid,r,keys,mode in self._by[group]:
            tokens=[g.checksum([*address,k]) for k in keys]
            require(all(t in issues for t in tokens))
            old=[issues.pop(t) for t in tokens]
            require(all(not i['evidence'] for i in old))
            proof=g.checksum([DIGEST,digest,sid,address,r,old])
            terms=[g.checksum([proof,i,v['pin']]) for i,v in enumerate(r['terms'])]
            data[proof]=(dict(entries=tokens,terms=terms,mode=mode,proof=proof,authority='comparison-only',permissions=[]),r)
        return Edition(data)
DIGEST='f1022bd404fb503fa387575b9cb6aea806b2664ed822a33db0b300731ddde6e7'
