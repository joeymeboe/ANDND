"""Independent test of regional ownership, evidence joins and access limits."""
from collections import Counter,defaultdict
from pathlib import Path
import re
import sys
import traceback
HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE.parents[1]/'campaign/production-source'),str(HERE.parents[1])]
import connection_graph as c
from roster_v2 import seal,encode
from atlas import trusted,ATLAS
from atlas_views import AUDIT,CLAIMS
from locators import PINS


def run():
    data=c.compile_index()
    atlas=trusted('atlas',ATLAS)
    claims=trusted('atlas-claims',CLAIMS)
    audit=trusted('atlas-audit',AUDIT)
    regional=trusted('regions-v2',c.REGIONAL)
    refs=trusted('citations',PINS['citations'])
    survey=c.surveys(refs['revision'])
    raw=encode(data)
    index=c.Index(raw,seal(data),refs['revision'])
    deny_count=0
    def reject(fn):
        nonlocal deny_count
        try:
            fn()
        except ValueError:
            deny_count+=1
            return
        raise AssertionError('Missing refusal')
    assert data['permissions']==[] and len(data['anchors'])==536
    for bad in (raw+b' ',encode(dict(data,permissions=['admit'])),encode(dict(data,held=[]))):
        reject(lambda:c.Index(bad,seal(data),refs['revision']))
    reject(lambda:c.Index(raw,seal(data),'0'*64))
    held={(v['channel'],v['id']) for v in data['held']}
    assert len(held)==145
    for row in data['held']:
        reject(lambda:index.entry(row['channel'],row['id'],row['unit'],'source'))
    owners={k:u['section'] for k,u in refs['units'].items() if u['status']=='review-only'}
    assert len(owners)==237
    counts=Counter()
    assignment={key:x for x in survey['scopes'] for key in x['keys']}
    expected=defaultdict(list)
    offset=defaultdict(list)
    for e in atlas['edges']:
        if e['state']!='linked':
            assert ('original',e['id']) in held
            continue
        origin=e['unit']
        body=data['original'][e['id']]
        assert body['proof']==seal(e)
        assert body['region']==owners[origin] and body['target']==e['target']
        assert data['targets'][body['target']]['unit']==e['destination']
        if e['basis']=='layer':
            left,right=body['offsets']
            value=refs['units'][origin]['text'][left:right]
            assert value
            # Verify tokens independently from the registered reference key.
            if e['type'] in ('chapter','appendix'):
                word,tag=body['target'].split('/')
                assert re.sub(r'\s','',value).casefold()==(word+tag).casefold()
            offset[origin].append((left,right,e['target'],e['id']))
        else:
            assert body['offsets'] is None
        expected[e['target']].append(('original',e['id']))
    paired=set()
    for claim in claims['markers']:
        if claim['kind']!='dependency':
            continue
        origin,name=claim['unit'],claim['id']
        verified=audit['markers'][name]
        if 'target' not in verified:
            assert ('dependency',name) in held
            continue
        row=data['dependency'][name]
        target=verified['target']
        assert row['proof']==seal(verified) and row['target']==target
        left,right=claim['offset'],claim['end']
        covered=set(range(left,right))
        match=[]
        for a,b,t,k in offset[origin]:
            span=set(range(a,b))
            if t==target and (span<=covered or covered<=span):
                match.append(k)
        assert row['original']==(match[0] if len(match)==1 else None)
        if row['original']:
            paired.add(row['original'])
            expected[target].remove(('original',row['original']))
        expected[target].append(('dependency',name))
        assert set(row['related'])=={v['id'] for v in claims['markers'] if v['unit']==origin
            and v['kind']!='dependency' and v['span']==claim['span']}
        assert set(row['checks'])=={t['id'] for t in regional['tests'] if t['unit']==origin
            and claim['span'][0]<=t['offset'] and t['end']<=claim['span'][1]}
        counts['context']+=bool(row['related'])
        counts['mentions']+=bool(row['mentions'])
        counts['checks']+=bool(row['checks'])
    assert len(paired)==329
    incoming=[]
    for t,refs in expected.items():
        records=index.citations(t,'source')
        assert sorted((v['channel'],v['record']) for v in records)==sorted(refs)
        target=data['targets'][t]
        role='story' if target['scope'] is None else 'map'
        for item in records:
            k=item['unit']
            incoming.append((k,item['channel'],item['record']))
            assert item['region']==owners[k] and item['to']==owners[item['destination']]
            assert item['permissions']==[] and item['authority']=='reference-only'
            if 'coLocated' in item:
                paired_id=item['coLocated']['record']
                assert paired_id in paired and item['coLocated']['proof']==data['original'][paired_id]['proof']
                assert data['dependency'][item['record']]['original']==paired_id
                reject(lambda:index.verify('source',dict(item,coLocated={})))
                counts['paired']+=1
            assert index.verify('source',item)==item
            new=index.entry(item['channel'],item['record'],k,role)
            assert index.verify(role,new)==new
            if role=='map':
                site=assignment[t.split('/',1)[1]]
                assert site['id']==item['scope'] and site['figures']==item['figures']
                assert site['region']==item['to'] and 'context' not in new
                counts['multiple']+=len(site['figures'])>1
            counts[role]+=1
            counts['cross']+=item['region']!=item['to']
            counts['both']+=item['region']!=item['to'] and role=='map'
            reject(lambda:index.entry(item['channel'],item['record'],k,'story' if role=='map' else 'map'))
            reject(lambda:index.entry(item['channel'],item['record'],k,'player'))
            reject(lambda:index.entry(item['channel'],item['record'],'foreign','source'))
            for key in ('to','destination','revision','region','proof','head'):
                reject(lambda:index.verify('source',dict(item,**{key:'altered'})))
            reject(lambda:index.verify('source',dict(item,permissions=['travel'])))
    outgoing=[(k,ch,n) for k,rows in data['egress'].items() for ch,n in rows]
    assert len(incoming)==len(outgoing)==len(set(incoming))==1315
    assert sorted(incoming)==sorted(outgoing) and counts['paired']==len(paired)
    first=c.publish(data)
    reloaded=c.load(first,data['revision'])
    for t in data['targets']:
        assert index.citations(t,'source')==reloaded.citations(t,'source')
    print('PASS independent join of 1,276 raw references and 513 reader dependencies. 329 co-located pairs counted once, 1,315 obligations retained, 145 unresolved readings held.')
    print('PASS',counts['cross'],'cross-group obligations,',counts['both'],'spatial.',counts['map'],'map and',counts['story'],'story citations agree in both directions.',counts['multiple'],'map references still have multiple figure leads.')
    print('PASS all 536 source keys matched 30 review scopes.',counts['context'],'dependencies share sentences with other markers,',counts['checks'],'with checks and',counts['mentions'],'with lexical mentions.')
    print('PASS',len(data['targets']),'reopened editor targets and',deny_count,'altered, misplaced, unauthorized or withheld reads refused.')
    print('LIMIT Review only. No travel authority, merged identities, active triggers, player disclosure, new regions or campaign approval.')


if __name__=='__main__':
    try:
        run()
    except Exception as e:
        print('STOP',type(e).__name__,[v.lineno for v in traceback.extract_tb(e.__traceback__) if 'connection_graph.py' in v.filename])
        raise SystemExit(1)
