"""Reconcile every new editor citation without granting an unsupported use."""
import sys,traceback,json
from collections import Counter,defaultdict
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root)]
import atlas_addendum as A
from atlas import require,g

def run():
    data=A.verified();require(A.build()==data)
    prior=A.B.verified()
    revision=data['revision']
    consumer=A.Supplement(revision);base=A.B.Curator(revision)
    counts=Counter();lookup=Counter();seen=set();tokens=set()
    def deny(fn,*args):
        try:fn(*args)
        except ValueError:counts['denials']+=1;return
        raise AssertionError
    deny(A.Supplement,'old')
    for name,batch in prior['groups'].items():
        n=int(name)
        records={q['id']:q for q in batch['records']}
        issues={q['entry']:q for q in batch['issues']}
        watch={i for i,q in records.items() if q['kind']=='cue-condition' and q['state']=='withheld'}
        decisions={i for i,q in records.items() if q['kind']=='decision' and i in issues
                   and issues[i]['reason']=='unresolved-save'}
        additions={q['entry'] for q in data['groups'][name] if q['reading']=='partial-save'}
        require(additions<=decisions)
        counts['unsupportedSaves']+=len(decisions-additions)
        expected=watch|additions
        for role in A.B.ROLES:
            raw=base.export(role,n)
            reference=json.loads(raw)
            fresh=consumer.export(raw,role,n)
            obs=consumer.inspect(raw,fresh,role,n)
            require(obs['parent']==g.checksum(reference) and obs['permissions']==[])
            allowed={k for k in expected if role in ('source',records[k]['role'])}
            entries={g.checksum([A.B.BUNDLE,revision,role,n,k]):k for k in allowed}
            require(len(entries)==len(obs['changes']))
            for r in obs['changes']:
                require(set(r)=={'token','issue','reading','mode','receipt','permissions'})
                k=entries.pop(r['token'])
                require(not r['permissions'] and r['receipt'] not in seen and r['token'] not in tokens)
                seen.add(r['receipt']);tokens.add(r['token'])
                require(r['issue']==g.checksum([A.B.BUNDLE,revision,role,n,issues[k]['identity']]))
                require(k.encode() not in fresh and records[k]['source'].encode() not in fresh)
                if role=='source':lookup[r['reading']]+=1
                if r['reading']=='partial-save':require(role in ('source','rule'))
                else:require(role in ('source','story'))
            require(not entries)
            counts[role]+=len(obs['changes']);counts['views']+=1
            deny(consumer.inspect,raw,fresh+b' ',role,n)
            deny(consumer.inspect,raw+b' ',fresh,role,n)
            deny(consumer.inspect,raw,fresh,'story' if role=='source' else 'source',n)
            deny(consumer.inspect,raw,fresh,role,(n+1)%25)
            if obs['changes']:
                altered=json.loads(fresh)
                altered['changes'][0]['permissions']=['activate']
                deny(consumer.inspect,raw,g.encode(altered),role,n)
                altered['changes'].pop()
                deny(consumer.inspect,raw,g.encode(altered),role,n)
            require(base.export(role,n)==raw)
    require(counts['source']==835 and counts['story']==834 and counts['rule']==1)
    require(counts['unsupportedSaves']==8 and counts['views']==125)
    require(not counts['map'] and not counts['encounter'])
    print('PASS',json.dumps(dict(counts),sort_keys=True))
    print('PASS unique editor dispositions',json.dumps(dict(lookup),sort_keys=True))
    print('Prior views unchanged. Both alternate branches already existed. Seven timing limits and one failure comparison add no activation or permission.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
