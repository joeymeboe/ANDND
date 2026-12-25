"""Compare the source manifest to an independent graph and disposable histories."""
from collections import Counter
from copy import deepcopy
from itertools import product
from pathlib import Path
from secrets import token_bytes
import json
import subprocess
import sys
import traceback
HERE=Path(__file__).resolve()
sys.path[:0]=[str(HERE.parents[2]/'campaign/production-source'),str(HERE.parents[2])]
import connection_records as m
from connection_journey import Journey, approval
from connection_graph import publish
from atlas_identities import inputs,key

counts=Counter()


def deny(fn,*args):
    try:
        fn(*args)
    except ValueError:
        counts['denials']+=1
        return
    raise AssertionError('missing denial')


def compare(d):
    records=inputs()[0]
    links=[r for r in records if r['kind']=='route']
    nodes=[key('place',r['id']) for r in records if r['kind']=='place' and r['data']['traversable']]
    location={v:1<<i for i,v in enumerate(nodes)}
    rules=sorted(d['policies'])
    bits={v:1<<i for i,v in enumerate(rules)}
    assert len(nodes)==66 and len(rules)==13 and len(links)==72
    assert sum(bool(v['assignment']) for v in d['places'].values())==57
    assert sum(bool(v['staged']) for v in d['places'].values())==16
    adj=[]
    for ref in links:
        r=ref['data']
        k=key('route',ref['id'])
        a,b=key('place',r['start']),key('place',r['end'])
        p=key('rule',r['rule']) if r['gate']!='open' else None
        s=d['links'][k]
        assert s['basis']==ref['basis']=='inferred' and r['twoWay'] and s['source']==m.g.checksum(ref)
        assert r['distanceFt'] is None and r['sight'] is None
        assert (a,b,p)==(s['a'],s['b'],s['gate'])
        assert m.push(d,a,k)==b and m.push(d,b,k)==a
        gate=bits[p] if p is not None else 0
        adj.append((location[a],location[b],gate))
        counts['gated']+=bool(p)
        counts['checks']+=bool(p and d['policies'][p]['check'])
        counts['staged']+=bool(s['control'])
        counts['levels']+=d['places'][a]['level']!=d['places'][b]['level']
        counts['paired']+=bool(d['places'][a]['assignment'] and d['places'][b]['assignment'])
    entry=d['quest']['entry']
    # Every gate combination has an independent bit-set flood from entry.
    # This upper bound on connectivity never enables a gate at runtime.
    for mask in range(1<<len(bits)):
        active={r for r in rules if mask&bits[r]}
        seen=location[entry]
        before=None
        while before!=seen:
            before=seen
            for a,b,gate in adj:
                if (not gate or gate&mask) and seen&(a|b):
                    seen|=a|b
        paths=m.shortest(d,entry,active)
        assert seen==sum(location[k] for k in paths)
        counts['variants']+=1
        if not mask:counts['open']=len(paths)
    assert len(paths)==66
    # Independent all-pairs distances by Floyd-Warshall.
    distances=[[0 if a==b else 999 for a in nodes] for b in nodes]
    for a,b,_ in adj:
        i,j=a.bit_length()-1,b.bit_length()-1
        distances[i][j]=distances[j][i]=1
    for k in range(len(nodes)):
        for i,row in enumerate(distances):
            for j in range(len(nodes)):
                row[j]=min(row[j],row[k]+distances[k][j])
    for i,orig in enumerate(nodes):
        routes=m.shortest(d,orig,rules)
        for j,end in enumerate(nodes):
            path=routes[end]
            assert len(path)==distances[i][j]
            current=orig
            for link in path:
                current=m.push(d,current,link)
            assert current==end
            counts['pairs']+=1
    for name,row in d['links'].items():
        if row['gate']:
            assert name not in m.shortest(d,row['a'],set(rules)-{row['gate']}).get(row['b'],[])
    assert (counts['gated'],counts['staged'],counts['paired'])==(17,16,46)
    assert len(d['held'])==2 and d['permissions']==[]


def exercise(stamp,d):
    edition=d['revision']
    secret=token_bytes(32)
    q=d['quest']
    p=m.program(edition)
    rules=set(d['policies'])
    early=rules-{d['links'][q['tied']]['gate']}
    active=set()
    for i,(actor,item,branch) in enumerate(product(('first','second'),q['items'],q['choices'])):
        other='second' if actor=='first' else 'first'
        trial=str(i)*24
        def fresh():
            return Journey(stamp,edition,trial,secret)
        ledger=fresh()
        def compare_checkpoint():
            body=ledger.save()
            restored=fresh().reopen(body,ledger.head)
            assert restored.status()==ledger.status() and restored.view(actor)==ledger.view(actor)
            deny(fresh().reopen,body,'f'*64)
            edit=deepcopy(body)
            edit['state']['grouped']=not edit['state']['grouped']
            deny(fresh().reopen,edit,ledger.head)
            if body['steps']:
                edit=deepcopy(body)
                edit['steps'].pop()
                deny(fresh().reopen,edit,ledger.head)
            data=[stamp,edition,trial,secret.hex(),body,ledger.head,ledger.view(actor),actor]
            r=subprocess.run([sys.executable,'-B',HERE,'--restore'],input=m.encode(data),capture_output=True,timeout=20)
            assert not r.returncode and r.stdout==b'OK\n' and not r.stderr
            counts['cold']+=1
        def act(kind,record,who=actor):
            return dict(actor=who,kind=kind,record=record)
        def block(a):
            old=ledger.head
            deny(ledger.challenge,'trial','preview',a)
            assert ledger.head==old
        def transact(a,*,cancel=False,cold=False,negative=False):
            before=ledger.status()
            for stage in ('preview','cancel' if cancel else 'confirm'):
                cmd=ledger.challenge('step-'+str(ledger.status()['revision']),stage,a)
                auth=approval(secret,cmd)
                if negative:
                    previous=ledger.head
                    deny(ledger.advance,dict(cmd,head='0'*64),auth)
                    deny(ledger.advance,cmd,dict(auth,proposal='x'))
                    if auth['terms']:
                        deny(ledger.advance,cmd,dict(auth,terms=auth['terms'][:-1]))
                    assert ledger.head==previous
                ack=ledger.advance(cmd,auth)
                assert ack==ledger.advance(cmd,auth)==ledger.head
                counts['retries']+=1
                if stage=='preview':
                    pending=ledger.status()
                    assert all(before[k]==pending[k] for k in before if k not in ('revision','chain','pending'))
                    if cold:compare_checkpoint()
                    if negative:
                        block(a)
                        deny(ledger.challenge,'change','confirm',dict(a,actor='wrong'))
            if cancel:
                after=ledger.status()
                assert all(before[k]==after[k] for k in before if k not in ('revision','chain'))
            elif a['kind']=='compare':
                old=before['positions'][a['actor']]
                target=m.push(d,old,a['record'])
                assert ledger.status()['positions'][a['actor']]==target
                assert ledger.status()['positions'][other]==(target if before['grouped'] else before['positions'][other])
                assert ledger.status()['custody']==before['custody']
                active.add((a['record'],old))
        def move(target,all_rules=False):
            orig=ledger.status()['positions'][actor]
            for name in m.shortest(d,orig,rules if all_rules else early)[target]:
                transact(act('compare',name))
            assert ledger.status()['positions'][actor]==target
        assert ledger.view(actor)==ledger.view(other)
        block(act('event',q['complete']))
        move(q['search'])
        block(act('event',q['access']))
        block(act('compare',q['tied']))
        move(d['items'][item]['site'])
        transact(act('take',item),negative=True)
        block(act('take',item))
        transact(act('give',item))
        move(q['search'])
        block(act('event',q['access']))
        transact(act('give',item,other))
        transact(act('event',q['access']),cancel=True,negative=True)
        transact(act('event',q['access']),negative=True)
        block(act('event',q['access']))
        assert ledger.view(other)['observed']==[]
        transact(act('separate','party'))
        transact(act('compare',q['tied']),cancel=True,negative=True,cold=i==0)
        transact(act('compare',q['tied']),negative=True)
        assert ledger.status()['positions'][other]==q['search']
        block(act('report',q['access']))
        block(act('give',item))
        block(act('rejoin','party'))
        if i==0:compare_checkpoint()
        transact(act('compare',q['tied']),negative=True)
        transact(act('report',q['access']))
        assert ledger.view(other)['observed']==['report']
        block(act('report',q['access']))
        block(act('report',q['access'],other))
        transact(act('rejoin','party'))
        if i==0:
            for name,row in d['links'].items():
                move(row['a'],True)
                transact(act('compare',name),negative=True)
                transact(act('compare',name),negative=True)
            for person,row in d['residents'].items():
                move(row['site'],True)
                transact(act('conversation',person))
            for encounter,row in d['encounters'].items():
                move(row['site'],True)
                transact(act('encounter',encounter))
                block(act('encounter',encounter))
        move(q['branchAt'],True)
        block(act('event',branch))
        transact(act('event',q['decision']),negative=True)
        assert p['decision']['at']==ledger.status()['positions'][actor]
        if i==1:compare_checkpoint()
        transact(act('event',branch),negative=True)
        for v in q['choices']:block(act('event',v))
        move(q['finishAt'],True)
        if i==1:compare_checkpoint()
        transact(act('event',q['complete']),negative=True)
        block(act('event',q['complete']))
        final=ledger.status()
        assert final['milestones']==[q['access'],q['decision'],branch,q['complete']]
        assert final['custody'][item]==actor and len(final['encounters'])==(8 if i==0 else 0)
        assert ledger.view(other)['observed']==['report']
        assert final['permissions']==[] and final['scope']=='comparison-only'
        assert all(x['via']=='direct' for x in final['observations'][actor])
        assert all(set(ledger.view(w))=={'grouped','revision','holdings','observed','pending'} for w in ('first','second'))
        counts['histories']+=1
    assert len(active)==144
    # A different key, a rewind or a divergent equal-length branch is not a valid resume.
    a=fresh()
    b=fresh()
    cmd=a.challenge('before','preview',dict(actor='first',kind='separate',record='party'))
    a.advance(cmd,approval(secret,cmd))
    other=b.challenge('other','preview',dict(actor='first',kind='separate',record='party'))
    b.advance(other,approval(secret,other))
    newer=a.challenge('after','confirm',cmd['action'])
    deny(b.advance,newer,approval(secret,newer))
    deny(Journey(stamp,edition,trial,token_bytes(32)).reopen,a.save(),a.head)
    deny(Journey(stamp,edition,'f'*24,secret).reopen,a.save(),a.head)
    deny(fresh().reopen,b.save(),a.head)
    deny(m.load,stamp,'foreign')
    counts['directions']=len(active)


def main():
    if sys.argv[1:]==['--restore']:
        stamp,edition,trial,secret,body,latest,view,actor=json.load(sys.stdin)
        reader=Journey(stamp,edition,trial,bytes.fromhex(secret))
        reader.reopen(body,latest)
        assert reader.view(actor)==view
        print('OK')
        return
    d=m.compile_index()
    compare(d)
    stamp=publish(d)
    assert m.load(stamp,d['revision'])==d
    exercise(stamp,d)
    print('PASS 72 inferred route records, 57 assigned keys, 46 routes with two keyed endpoints, 16 exact staged pairs and 2 excluded boundary records. 13 explicit policies on 17 inferred connections.')
    print('PASS',counts['pairs'],'shortest path comparisons and',counts['variants'],'gate combinations.',counts['open'],'sites reachable with ungated edges only, 66 with every hypothetical gate supplied.')
    print('PASS',counts['directions'],'conditional direction comparisons and',counts['histories'],'independent custody, event and return histories. Reconciled the explicit program, both travelers, alternatives, reports, 5 speaker and 8 encounter references.')
    print('PASS',counts['cold'],'fresh-process reopens,',counts['retries'],'idempotent retries,',counts['denials'],'rejected operations. No automatic story, health, timing or reward changes.')
    print('LIMIT Inferred route graph and disposable host attestations only. No distances, sight, physical placement, access authority, approved regional crossings or gameplay grants.')


if __name__=='__main__':
    try:main()
    except Exception as e:
        print('STOP',type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__) if 'connection_' in x.filename])
        raise SystemExit(1)
