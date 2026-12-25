"""Focused comparison at the restricted editor boundary. No dialogue or game writes."""
from collections import Counter
from itertools import product
from pathlib import Path
import json,sys,traceback
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root/'private/campaigns/production-source'),str(root)]
import condition_batches35 as B
import atlas_extensions as T
import atlas_verdict as V
from atlas import L,g,require,pin

def reference(mode,states):
    yes=states.count(True);no=states.count(False);size=len(states)
    if mode in ('any','positive','expiry-any','termination'):
        truth='inspect' if mode in ('any','positive') else 'expired'
        negative='unwritten' if truth=='inspect' else 'continuing'
        return truth if yes else negative if no==size else 'pending'
    if mode=='all':return 'unwritten' if no else 'inspect' if yes==size else 'pending'
    if mode in ('while','except-if'):
        if states[0] is False:return 'unwritten'
        if None in states:return 'pending'
        return ('expired' if mode=='while' else 'exception') if states[1] else 'inspect'
    if None in states:return 'pending'
    return {'necessary':['excluded','other-requirements'],'trigger':['unwritten','reading-trigger'],
            'exception':['inspect','exception']}[mode][yes]

def main():
    d=B.verify();rev=d['revision']
    old=B.H.bound('quoted-terms',T.QUOTES)
    units,l,_=L.inputs()
    counts=Counter()
    require(len(old['rows'])==4 and len(old['held'])==63)
    parent=T.J.Editor(rev);reader=T.Reader(rev)
    def deny(fn,*args):
        try:fn(*args)
        except ValueError:counts['refusals']+=1;return
        raise AssertionError
    deny(T.Reader,'prior')
    applied=set();bygroup=Counter()
    held_checks=set(T.J.E.D.F.verified()['held'])
    for row in old['rows'].values():
        applied.add(row['previous']);bygroup[row['group']]+=1
    for k,r in d['rows'].items():
        text=units[r['unit']]['text']
        require(r['source']==units[r['unit']]['pin'] and not r['permissions'] and applied.isdisjoint(r['prior']))
        applied.update(r['prior']);bygroup[r['group']]+=1
        a,b=r['range']
        for v in [r['complete'],r['consequence'],*r['cues'],*r['terms']]:
            require(a<=v['start']<v['end']<=b and v['pin']==pin(text[v['start']:v['end']]))
        require(all(not p['missing'] for p in r['terms']+r['cues']))
        require(len(r['cues'])==len(r['prior']))
        require(all(p[1]==q[0] for p,q in zip(r['corroboration'],r['corroboration'][1:])))
        require(held_checks.isdisjoint(r['checks']))
        counts['repairedWords']+=len(r['repairs'])
        counts['effectOpticalHold']+=int(bool(r['consequence']['missing']))
        counts['priorMarkers']+=len(r['prior'])
        counts['localMarkers']+=len(r['prior']) if r['group']==B.I.verified()['group'] else 0
        counts['linkedConditions']+=bool(r['links'])
    require(len(applied)==149 and sum(len(r['prior']) for r in d['held'].values())==513)
    outcomes=V.outcomes.verified()['records']
    relevant={g.checksum(['cue-condition',r['unit'],m['id']]) for r in outcomes for m in r['held']}
    counts['resultMarkers']=len(applied&relevant)
    for group,total in bygroup.items():
        packet=parent.export('source',group)
        deny(reader.bind,packet,'story',group)
        deny(reader.bind,packet,'source',(group+1)%25)
        deny(reader.bind,packet+b' ','source',group)
        local=reader.bind(packet,'source',group)
        require(len(local.offers())==total)
        rerun=reader.bind(packet,'source',group)
        observed=set()
        for ticket in local.offers():
            terms=ticket['terms']
            require(observed.isdisjoint(ticket['entries']) and not ticket['permissions'])
            observed.update(ticket['entries'])
            for states in product((False,None,True),repeat=len(terms)):
                facts=dict(zip(terms,states))
                result=local.compare(ticket,facts)
                require(result['status']==reference(ticket['mode'],states))
                require((result['comparison'] is not None)==(result['status']=='inspect') and not result['permissions'])
                require(rerun.compare(json.loads(g.encode(ticket)),facts)==result)
                counts['branches']+=1
            deny(local.compare,dict(ticket,permissions=['story']),facts)
            deny(local.compare,dict(ticket,terms=[]),facts)
            deny(local.compare,ticket,{})
            deny(local.compare,ticket,{**facts,terms[0]:1})
            deny(local.compare,ticket,{**facts,'other':True})
    print('PASS',T.DIGEST,'quoted terms rebuilt and additional source comparisons bound across',len(bygroup),'groups.')
    print('PASS',json.dumps(dict(counts),sort_keys=True))
    print('PASS 4 quoted and 145 additional condition marks. 513 lack a full bounded comparison. Unknown, false and true inputs, scoped results and deterministic reopens. No activation.')

if __name__=='__main__':
    try:main()
    except Exception as e:
        print(type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
