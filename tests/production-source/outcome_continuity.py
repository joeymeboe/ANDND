"""Cross-check signed route comparisons against the independent event ledger."""
from copy import deepcopy
from itertools import product
from collections import Counter
from secrets import token_bytes
from pathlib import Path
import json
import sys
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root)]
import outcome_continuity as o
import connection_records as m
from connection_journey import approval

def run():
    version=json.loads((m.BASE/'outcome-program.json').read_bytes())['revision']
    d=m.load(o.ROUTES,version)
    p=m.program(version)
    q=d['quest']
    early=set(d['policies'])-{d['links'][q['tied']]['gate']}
    cases=[]
    expected=[]
    stats=Counter()
    def deny(fn):
        try:fn()
        except (AssertionError,ValueError):stats['refused']+=1
        else:raise AssertionError()
    for i,(actor,item,choice) in enumerate(product(o.PEOPLE,q['items'],q['choices'])):
        peer=o.OTHER[actor]
        trial=f'trial{i:020d}'
        secret=token_bytes(32)
        game=o.Journey(o.ROUTES,version,trial,secret)
        def checkpoint(count,claims,pending=False,messages=0):
            case=dict(edition=version,trial=trial,secret=secret,saved=game.save(),latest=game.head)
            cases.append(case)
            expected.append((count,claims,pending,messages,count==4))
            return case
        def step(who,kind,ident,stage):
            body=dict(actor=who,kind=kind,record=ident)
            cmd=game.challenge('s'+str(game.status()['revision']),stage,body)
            signature=approval(secret,cmd)
            return game.advance(cmd,signature)
        def approved(who,kind,ident):
            step(who,kind,ident,'preview')
            step(who,kind,ident,'confirm')
        def reach(dest):
            enabled=d['policies'] if game.status()['milestones'] else early
            for link in m.shortest(d,game.status()['positions'][actor],enabled)[dest]:
                approved(actor,'compare',link)
            assert game.status()['positions'][actor]==dest
        checkpoint(0,0)
        reach(d['items'][item]['site'])
        approved(peer,'take',item)
        approved(peer,'give',item)
        reach(q['search'])
        step(actor,'event',q['access'],'preview')
        held=checkpoint(0,0,True)
        step(actor,'event',q['access'],'cancel')
        checkpoint(0,0)
        approved(actor,'event',q['access'])
        checkpoint(1,0)
        approved(actor,'report',q['access'])
        checkpoint(1,0,False,1)
        reach(q['branchAt'])
        approved(actor,'event',q['decision'])
        step(actor,'event',choice,'preview')
        checkpoint(2,0,True,1)
        step(actor,'event',choice,'confirm')
        effects=len(p['records'][choice]['terms']['effects'])
        checkpoint(3,effects,False,1)
        approved(actor,'report',choice)
        reach(q['finishAt'])
        step(actor,'event',q['complete'],'preview')
        checkpoint(3,effects,True,2)
        step(actor,'event',q['complete'],'confirm')
        final=checkpoint(4,effects,False,2)
        stats['routes']+=1
        assert game.status()['custody'][item]==actor
        deny(lambda:o.gather(**dict(final,secret=token_bytes(32))))
        deny(lambda:o.gather(**dict(held,latest=game.head)))
        deny(lambda:o.gather(**dict(final,trial='a'*24)))
        for mutate in ('position','custody','terms','result','report','order','missing'):
            bad=deepcopy(final['saved'])
            state=bad['state']
            if mutate=='position':
                state['positions'][actor]=q['branchAt']
            elif mutate=='custody':
                state['custody'][item]=peer
            elif mutate=='terms':
                bad['steps'][-1]['command']['terms'].pop()
            elif mutate=='result':
                state['milestones'][2]=next(x for x in q['choices'] if x!=choice)
            elif mutate=='report':
                state['observations'][peer][0]['via']='direct'
            elif mutate=='order':
                bad['steps'][-1],bad['steps'][-2]=bad['steps'][-2],bad['steps'][-1]
            else:
                bad['steps'].pop()
            deny(lambda:o.gather(**dict(final,saved=bad)))
    results=o.adjudicate(cases)
    assert len(results)==len(expected)==72
    assert len({r['head'] for r in results})==len(results)
    for result,expect in zip(results,expected,strict=True):
        actual=tuple(result[k] for k in ['direct','effects','pending','reports','completed'])
        assert actual==expect
        stats['pending']+=result['pending']
        stats['checkpoints']+=1
        if result['completed']:
            stats['completed']+=1
            stats['direct']+=result['direct']
            stats['reports']+=result['reports']
    assert stats['completed']==8 and stats['pending']==24
    print('PASS',json.dumps(dict(stats,permissions=0),sort_keys=True))
    print('LIMIT replay-only route comparisons, conditional host attestations, explicitly separated direct and reported observations. No physical or story grants.')

if __name__=='__main__':
    try:run()
    except Exception as e:
        t=e.__traceback__
        loc=[]
        while t:
            loc.append(str(t.tb_lineno));t=t.tb_next
        raise SystemExit('Cross-check stopped at '+','.join(loc)) from None
