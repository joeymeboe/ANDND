"""Join exact decision intervals to the sealed role and obligation registers."""
from atlas import g,require
from atlas_rulebook import bound
from collections import defaultdict
from copy import deepcopy
import atlas_review36 as R
import seam_review_cases as S

DIGEST='111b9fbf09b70dbab6145f85bb6eb869742af596339e6eceebaf018cee1095f6'
def verified():
    return bound('decision-cuts37',DIGEST)

def join():
    def load(pin):return S.pinned(S.BASE/('connection-'+pin+'.json'),pin)
    d=verified();old=S.book.read();matrix=load(S.MATRIX);observed=load(S.COVERAGE)
    trials={x['id']:x for x in S.trusted('regions-v2',S.book.REGIONS)['tests']}
    require(d['revision']==old['revision']==matrix['revision']==observed['revision'])
    require(observed['basis']==S.MATRIX and d['inputs'][:5]==[S.book.BRANCHBOOK,S.book.REGIONS,S.MATRIX,S.COVERAGE,R.EDITION])
    require(not d['permissions'] and set(matrix['rows'])==set(observed['observations']))
    checks=defaultdict(dict);receipts=defaultdict(list)
    for key,x in d['rows'].items():
        token=x['check'];r=old['rows'][token];check=trials[token]
        require(not x['permissions'] and x['eligibility'] is None and x['basis']==g.checksum([r,check]))
        require(x['unit']==r['unit']==check['unit'] and all(c['role']=='unresolved' for c in r['conditions']))
        require(key in {g.checksum(['cue-condition',r['unit'],c['marker']]) for c in r['conditions']})
        checks[token][key]=x
    for k,row in matrix['rows'].items():
        expect=row['expect']
        if type(expect) is not dict or expect.get('via') not in checks:continue
        if row['kind']=='attached':continue  # Separate follow-up retains its own decision and evidence.
        key=expect['via'];r=old['rows'][key]
        require(row['source']==S.seal(trials[key]) and row['key'][0]==key)
        status=observed['observations'][k]
        require(row['kind'] in ('verdict','missing-term','opt-out'))
        if row['kind'] in ('verdict','opt-out'):
            require(expect['context']==r['conditions'] and expect['evidence']==r['source'])
            require(expect['guard']==r['guards'] and expect['terms']==r['requirements'])
            require(expect['dc']==trials[key]['checks'][row['key'][1]]['dc'])
        require(status in ('passed','denied'))
        receipts[key].append([k,status,g.checksum(row)])
    result={}
    for k,by in checks.items():
        row=next(iter(by.values()));lane=row['lane']
        require(len(by)==len(old['rows'][k]['conditions'])==(2 if lane=='expiry-any' else 1))
        require(all(r['lane']==lane and r['group']==row['group'] for r in by.values()) and receipts[k])
        result[k]=dict(lane=lane,entries=sorted(by),group=row['group'],prior=g.checksum(by),
                       obligations=sorted(receipts[k]),permissions=[])
    return result

class Source:
    def __init__(self,revision):
        self._parent=R.Editor(revision);self._rev=revision
        self._links=join()

    def bind(self,raw,role,group):
        require(role=='source')
        view=self._parent.restore(raw,role,group)
        tokens={r['token'] for r in view['issues'] if r['owner']=='story' and r['state']=='withheld'}
        table={}
        for link in self._links.values():
            if group!=link['group']:continue
            address=[R.J.E.B.BUNDLE,self._rev,role,group]
            ids=[g.checksum([*address,k]) for k in link['entries']]
            require(set(ids)<=tokens)
            p=g.checksum([DIGEST,view['edition'],address,link])
            table[p]=dict(entries=ids,terms=[g.checksum([p,i]) for i in range(len(ids))],
                          proof=p,lane=link['lane'],permissions=[])
        return Cases(table)

class Cases:
    def __init__(self,table):self._table=table
    def offers(self):return deepcopy(list(self._table.values()))
    def compare(self,ticket,facts):
        require(type(ticket) is dict and type(ticket.get('proof')) is str and ticket['proof'] in self._table)
        r=self._table[ticket['proof']]
        require(g.encode(ticket)==g.encode(r) and type(facts) is dict and set(facts)==set(r['terms']))
        v=[facts[t] for t in r['terms']]
        if r['lane']=='threshold':
            # A different printed difficulty is not the existing adjudication.
            status=R.decide('positive',v)
            status={'pending':'pending','unwritten':'base-reference','inspect':'other-threshold'}[status]
        else:
            status=R.decide({'directive':'trigger','expiry-any':'expiry-any',
                             'predicate':'positive','consequent':'positive'}[r['lane']],v)
        return dict(status=status,decision=None,receipt=g.checksum([r,v,status]),
                    permissions=[],effect=None,eligibility=None)
