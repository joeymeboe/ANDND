"""Check the private rehearsal obligations. Emit aggregate counts only."""
from collections import Counter
from hashlib import sha256
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from secrets import token_bytes
import os
import json
import sys
import subprocess
import traceback

HERE=Path(__file__).resolve()
sys.path[:0]=[str(HERE.parents[2]/'campaign/production-source'),str(HERE.parents[2])]
import connection_obligations as m
import outcome_continuity as joint
from connection_journey import approval, Journey, PEOPLE, OTHER
from connection_records import shortest
from atlas_branchbook import compare_pair
from connection_graph import publish, encode

PIN='949adb9ade7bbc07e003da501858bdacd8a657586a3cae5d826cbdf704aab5e9'


def run_node(matrix):
    js=HERE.with_name('connection-obligations.cjs')
    # A separate local pipe carries disposable checkpoint bytes. The second
    # process gets no prior predictions and returns aggregate digests only.
    rd,wr=os.pipe()
    with os.fdopen(rd,'rb') as f, ThreadPoolExecutor(max_workers=1) as pool:
        pending=pool.submit(f.read)
        try:
            out=subprocess.run(['node',js,str(wr)],pass_fds=(wr,),input=encode(matrix),
                               capture_output=True,timeout=90)
        finally:
            os.close(wr)
        checkpoints=pending.result()
    if out.returncode:
        print('Failed at reader lines',','.join(str(int(t)) for t in out.stderr[5:].strip().split(b',') if t.isdigit()))
        raise ValueError()
    report=json.loads(out.stdout)
    packet=json.loads(checkpoints)
    report['proof']=packet['proof']
    reload=subprocess.run(['node',js,'--restart'],input=json.dumps(packet['slots'],ensure_ascii=False).encode(),
                          capture_output=True,timeout=90)
    if reload.returncode:
        print('Failed at restart lines',','.join(str(int(t)) for t in reload.stderr[5:].strip().split(b',') if t.isdigit()))
        raise ValueError()
    stats=report['stats']
    expected=report['expected']
    assert json.loads(reload.stdout)==expected
    stats['stale']=stats['restored']=len(expected)
    assert len(expected)==stats['regional']+stats['reader']
    return report


def quest_controls(matrix,route):
    """Depart, return and report after the private choice, before completion.

    Use comparisons with explicit synthetic host grants in both directions.
    Never add a physical edge to the approved reader.
    """
    q=route['quest']
    edition=matrix['revision']
    claims=m.program(edition)
    observed=[]
    cases=[]
    early=set(route['policies'])-{route['links'][q['tied']]['gate']}
    for item in q['items']:
        pairs=[]
        for i,choice in enumerate(q['choices']):
            code=m.seal(['quest',[item,choice]])
            need=matrix['rows'][code]['expect']
            observed.append(code)
            assert need['scriptedOnly'] is True and need['at']==claims['decision']['at']
            actor=PEOPLE[i]
            peer=OTHER[actor]
            secret=token_bytes(32)
            trial='test'+str(len(cases)).zfill(20)
            game=Journey(m.ROUTES,edition,trial,secret)
            def ask(kind,key,stage='preview'):
                action=dict(kind=kind,actor=actor,record=key)
                return game.challenge('c'+str(game.status()['revision']),stage,action)
            def approve(kind,key):
                for stage in ('preview','confirm'):
                    c=ask(kind,key,stage)
                    ticket=approval(secret,c)
                    head=game.advance(c,ticket)
                    assert game.advance(c,ticket)==head
            def reach(where):
                s=game.status()
                active=route['policies'] if s['milestones'] else early
                path=shortest(route,s['positions'][actor],active)[where]
                for link in path:approve('compare',link)
                assert game.status()['positions'][actor]==where
            def reject(kind,key):
                head=game.head
                try:ask(kind,key)
                except ValueError:pass
                else:raise AssertionError()
                assert game.head==head
            assert game.status()['positions'][actor]==need['entry']
            reach(route['items'][item]['site'])
            approve('take',item)
            reach(q['search'])
            approve('event',need['access'])
            reach(need['at'])
            approve('event',q['decision'])
            approve('event',choice)
            reject('event',q['choices'][1-i])
            approve('separate','party')
            pre=game.status()
            # Pick a declared hypothetical neighbour away from this decision.
            link=next(k for k,v in route['links'].items() if need['at'] in (v['a'],v['b']))
            approve('compare',link)
            reject('report',choice)
            game=Journey(m.ROUTES,edition,trial,secret).reopen(game.save(),game.head)
            approve('compare',link)
            s=game.status()
            assert all(pre[f]==s[f] for f in ('positions','custody','milestones','observations'))
            assert not s['observations'][peer] and s['custody'][item]==actor
            approve('rejoin','party')
            approve('report',choice)
            reject('report',choice)
            reach(need['destination'])
            approve('event',need['complete'])
            reject('event',need['complete'])
            final=game.status()
            assert final['milestones']==[need['access'],q['decision'],choice,need['complete']]
            assert final['custody'][item]==actor and final['permissions']==[]
            assert [(r['record'],r['via']) for r in final['observations'][peer]]==[(choice,'report')]
            cases.append(dict(edition=edition,trial=trial,secret=secret,saved=game.save(),latest=game.head))
            pairs.append(final)
        assert pairs[0]['positions']==pairs[1]['positions']
        assert pairs[0]['milestones'][2]!=pairs[1]['milestones'][2]
    results=joint.adjudicate(cases)
    assert len(results)==4 and all(r['completed'] and r['direct']==4 and r['reports']==1
                                    and not r['permissions'] for r in results)
    return observed


def verify():
    matrix=m.compile_index()
    assert m.seal(matrix)==PIN and not matrix['permissions']
    rows=matrix['rows']
    assert len(rows)==1366
    assert all(k==m.seal([v['kind'],v['key']]) for k,v in rows.items())
    reviewed=m.read()
    actual=m.trusted('regions-v2',m.REGIONS)
    intro=m.trusted('intro',m.INTRO)
    route=m.load(m.ROUTES,matrix['revision'])
    # Independent enumeration by adjudicator mode and host. Include results
    # with no consequence and forbid the attached record as a primary action.
    defs={q['id']:q for q in actual['tests']}
    assert defs.keys()==reviewed['rows'].keys()
    modes=set()
    attached=set()
    for name,q in defs.items():
        if q['scope']=='group-member':
            attached.add(name)
        else:
            modes.add((name,0,0))
            if len(q['checks'])==2:modes.add((name,1,0))
            if q['options'].get('advantage') or q['options'].get('modifier'):modes.add((name,0,1))
    assert len(modes)==170 and len(attached)==1
    def of(kind):
        return [r for r in rows.values() if r['kind']==kind]
    assert {tuple(x['key']) for x in of('verdict')}=={(*t,v) for t in modes for v in (False,True)}
    assert {tuple(x['key']) for x in of('attached')}=={(k,0,0,v) for k in attached for v in (False,True)}
    assert {x['key'] for x in of('standalone')}==attached
    assert {tuple(x['key']) for x in of('opt-out')}==modes
    assert {tuple(x['key']) for x in of('missing-term')}=={
        (*t,j) for t in modes for j in range(len(defs[t[0]]['requires']))}
    for r in of('verdict')+of('attached'):
        token,choice=r['key'][0],r['key'][-1]
        b=reviewed['rows'][token]
        assert r['expect']['branch']==b['branches'][int(choice)]
        assert r['expect']['context']==b['conditions']
        if r['expect']['branch']['type']=='unspecified':
            assert list(r['expect']['branch'])==['type']
    assert {r['key'] for r in of('held-clause')}==set(reviewed['alternatives']['held'])
    assert {r['key'] for r in of('cue')}=={q['id'] for q in actual['obligations']}
    observed=[]
    for r in of('clause'):
        name,value=r['key']
        prediction=r['expect']
        assert compare_pair(name,prediction['when'],value)==prediction['claim']
        observed.append(m.seal([r['kind'],r['key']]))
    assert {tuple(x['key']) for x in of('hypothesis')}=={(k,v) for k in route['links'] for v in (False,True)}
    assert all(x['script'] is None and x['owner']==22 for x in of('hypothesis'))
    assert sum(bool(x['expect']['gate']) for x in of('hypothesis'))==34
    assert sum(x['expect']['staged'] for x in of('hypothesis'))==32
    assert sum(x['gap']=='deferred-boundary' for x in of('hypothesis'))==4
    staged=m.read_exact(m.BASE.parent/'production-maps'/'intro.andnd',m.STAGED)
    expected={(r['id'],r['from'],r['to']) for r in staged['routes']}
    expected|={(r['id'],r['to'],r['from']) for r in staged['routes'] if r['back']}
    assert {(r['key'][0],r['expect']['start'],r['expect']['end']) for r in of('direction')}==expected
    for plan in matrix['plans']:
        at=intro['entry']
        for _,start,end in plan['steps']:
            assert at==start
            at=end
        assert at==intro['entry'] and set(map(tuple,plan['steps']))==expected
    assert {r['key'] for r in of('terminal')}=={x['id'] for x in staged['events'] if x['on']=='finish'}
    assert {r['key'][0] for r in of('condition')}=={c['id'] for c in intro['cases']}
    assert {r['key'] for r in of('unsupported')}==set(intro['unsupported'])
    # Probe the absent one-way case and preserve distinct defect types.
    one={'id':'test','from':'one','to':'two','back':False,'needs':['key']}
    assert m.compare([one],[one])=={('test',False):'required',('test',True):'forbidden'}
    assert m.compare([one],[dict(one,back=True)])['test',True]=='contradictory'
    assert set(m.compare([one],[]).values())=={'missing'}
    assert set(m.compare([one],[dict(one,needs=[])]).values())=={'contradictory'}
    assert set(m.compare([one],[dict(one,to='wrong')]).values())=={'contradictory'}
    assert set(m.compare([],[one]).values())=={'contradictory'}
    def refuse(fn):
        try:fn()
        except (ValueError,KeyError):return
        raise AssertionError()
    refuse(lambda:m.compare([one,one],[one]))
    refuse(lambda:m.compare([one],[dict(one,back=1)]))
    refuse(lambda:m.compare([one],[dict(one,to='one')]))
    held=next(k for k in rows if rows[k]['gap'])
    refuse(lambda:m.reconcile(matrix,[(held,None)]))
    refuse(lambda:m.reconcile(matrix,[('unknown',None)]))
    key=observed[0]
    refuse(lambda:m.reconcile(matrix,[(key,{}),(key,{})]))
    assert m.reconcile(matrix,[(key,dict(rows[key]['expect'],claim='changed'))])['failed']==1
    assert m.reconcile(matrix,[])['unvisited']==1082
    # Canonical key order on the private pipe, never rely on insertion order.
    observed.extend(quest_controls(matrix,route))
    rep=run_node(matrix)
    proof=rep['proof']
    def fields(pair):
        before,after=pair
        assert set(before)==set(after)==set(matrix['projection'])
        return {k for k in before if before[k]!=after[k]}
    assert fields(proof['equal']['pair'])==set() and len(set(proof['equal']['history']))==2
    assert {p['name'] for p in proof['pairs']}==set(matrix['projection'])
    assert all(fields(p['pair'])=={p['name']} for p in proof['pairs'])
    assert len(proof['arrivals'])==128 and len(proof['merges'])==64
    assert all(fields(p['pair'])==({'resources'} if p['changed'] else set()) for p in proof['merges'])
    assert len({p['site'] for p in proof['merges']})==16
    assert sum(p['return'] and p['changed']>0 for p in proof['merges'])==rep['stats']['returns']
    # Same canonical JSON domain as Area.canonical for arrays of string IDs.
    def tag(v):
        return sha256(encode(v).rstrip(b'\n')).hexdigest()
    for plan in matrix['plans']:
        for collect in (True,False):
            arrivals=[p for p in proof['arrivals'] if p['lead']==plan['lead'] and p['collect']==collect]
            assert [p['index'] for p in arrivals]==list(range(32))
            assert [p['edge'] for p in arrivals]==list(map(tag,plan['steps']))
            assert [p['to'] for p in arrivals]==[tag(step[2]) for step in plan['steps']]
    ordered=sorted(rows)
    ordinals=rep['observed']
    assert len(ordinals)==len(set(ordinals)) and all(type(v) is int and 0<=v<len(rows) for v in ordinals)
    observed.extend(ordered[i] for i in ordinals)
    assert len(observed)==len(set(observed))
    actualKinds=Counter(rows[k]['kind'] for k in observed)
    for kind in ['verdict','attached','standalone','opt-out','missing-term','margin','clause','direction',
                 'lack-gate','custody','local-check','cancel-check']:
        assert actualKinds[kind]==len(of(kind))
    totals=m.reconcile(matrix,[(k,rows[k]['expect']) for k in observed])
    seen=set(observed)
    pending=Counter(r['kind'] for k,r in rows.items() if not r['gap'] and k not in seen)
    assert totals==dict(passed=630,denied=452,unvisited=0,failed=0,unresolved=284) and not pending
    assert all(r['owner'] and (r['script'] or r['gap']) for r in rows.values())
    assert publish(matrix)==PIN
    # Store only authoring obligations and outcomes. No input checkpoints,
    # synthetic secrets, changing wall times or mutable test slots are saved.
    root=HERE.parents[2]
    inputs=[HERE,HERE.with_name('connection-obligations.cjs'),HERE.with_name('connection-obligation-events.cjs')]
    inputs.extend(root/'campaign/production-source'/f for f in (
        'connection-obligations.cjs','connection_obligations.py','connection_journey.py',
        'outcome_continuity.py','outcome-continuity.cjs','outcome-ledger.cjs','regions-v2.cjs',
        'atlas-branchbook.cjs','placement.cjs'))
    inputs.extend(root/'game'/f for f in ('area-play.js','area-store.js','area.js'))
    manifest=dict(authority='authoring-only',permissions=[],format='continuity.coverage.1',
        basis=PIN,revision=matrix['revision'],family=rep['stats'],counts=totals,
        inputs={str(x.relative_to(root)):sha256(x.read_bytes()).hexdigest() for x in inputs},
        observations={k:m.disposition(r,r['expect']) if k in seen else 'unresolved' for k,r in rows.items()},
        continuations=m.seal(rep['expected']),proof=proof)
    assert Counter(manifest['observations'].values())==Counter(totals)
    evidence=publish(manifest)
    print('PASS',PIN)
    print('Coverage',evidence)
    print('Inventory',json.dumps(dict(rows=len(rows),decisions=len(defs),modes=len(modes),
         records=Counter(r['kind'] for r in rows.values()),forward=16,reverse=16,
         hidden=2,conditional=2,oneWay=0,terminals=3,missing=0,contradictions=0,
         structuralExclusions=1,productionGrants=0),sort_keys=True))
    print('Rehearsal',json.dumps(rep['stats'],sort_keys=True))
    print('Focused run',json.dumps(totals,sort_keys=True))
    print('Bounded coverage only. 4 hypothetical quest returns, 0 travel grants, 0 campaign endings, 0 search cutoffs.')


if __name__=='__main__':
    try:
        if not __debug__:raise RuntimeError()
        verify()
    except Exception as exc:
        print('STOP',type(exc).__name__,[f.lineno for f in traceback.extract_tb(exc.__traceback__)])
        sys.exit(1)
