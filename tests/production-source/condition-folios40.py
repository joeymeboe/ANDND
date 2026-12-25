"""Cold, source-only verification. Aggregate output even on failed reads."""
from pathlib import Path
import sys,traceback
from itertools import product
from collections import Counter
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'campaign/production-source'))
import condition_folios40 as X
from atlas import require,g,L

def expected(mode,v,s):
    if mode=='modifier':return 'description-only'
    if mode=='guard-and-stop':
        if v[0] is None:return 'pending'
        if not v[0]:return 'unwritten'
        return {True:'stop-reference',False:'continuation-reference',None:'pending'}[v[1]]
    if mode=='elapsed-or-stop':
        if True in v or (s is not None and s>=3600):return 'stop-reference'
        if s is None or None in v:return 'pending'
        return 'continuation-reference'
    if all(v):return 'inspect'
    if all(x is not False for x in v):return 'pending'
    return 'unwritten'

def run():
    u,l,_=L.inputs()
    rev=l['revision']
    verified=X.verified(rev)
    require(X.build()==verified)
    parent=X.S.Reader(rev)
    reader=X.Reader(rev)
    cold=X.Reader(rev)
    base=X.R.O.R.Editor(rev)
    head=g.checksum(['folio-check',1])
    stats=Counter()
    modes=Counter()
    held=set()
    def reject(fn,*args):
        try:fn(*args)
        except ValueError:stats['refusals']+=1;return
        raise AssertionError
    reject(X.current,'a'*64)
    scans=X.Z.X.readings(u,l)
    for row in verified['rows'].values():
        a,b=row['run']
        run=scans[row['unit']]['layers'][0]['words'][a:b]
        require(row['reading']==g.checksum(run))
        require([i for line in row['lines']for i in range(*line['bounds'])]==list(range(a,b)))
        for line in row['lines']:
            require(len(line['checks'])==2 and line['checks'][0]['crop']!=line['checks'][1]['crop'])
            stats['lines']+=1
        f=row['formula']
        parts=f['terms']+[f[k]for k in ('period','scope','phrase')if f.get(k)]
        for part in parts:
            first,last=part['range']
            require(part['pin']==g.checksum(run[first:last]))
        poisoned=[r[:]for r in run]
        poisoned[1][1]+=120
        reject(lambda:list(X.lines(poisoned,0,len(poisoned))))
        stats['outcomeMarkers']+=row['outcome']
    for n,group in X.current(rev)['groups'].items():
        k=int(n)
        raw=base.export('source',k)
        old=parent.bind(raw,'source',k,head)
        check=reader.bind(raw,'source',k,head)
        fresh=cold.bind(raw,'source',k,head)
        reject(reader.bind,raw,'player',k,head)
        reject(reader.bind,raw,'source',k,'')
        reject(old.restore,fresh.export())
        reject(fresh.restore,old.export())
        require(fresh.restore(check.export())==group and check.offers()==fresh.offers())
        stats.update(group['counts'])
        stats['groups']+=1
        stats['withConditions']+=bool(group['counts']['heldConditions'])
        entries={v['token']:v for v in group['issues'].values()}
        for e in entries.values():
            if e['need']:held.add(e['need']['receipt'])
        for offer in old.offers():reject(fresh.compare,head,offer,{t:True for t in offer['terms']})
        for ticket in check.offers():
            records=[entries[i] for i in ticket['entries']]
            if records[0].get('edition')!=X.DIGEST:continue
            require(all(r['state']=='withheld' and not r['permissions'] and r['originalHold']
                        and not r['need'] and r['comparison'] for r in records))
            mode=ticket['mode']
            modes[mode]+=1
            stats['markers']+=len(records)
            terms=ticket['terms']
            require(len(terms)=={'modifier':0,'if':1}.get(mode,2))
            samples=[None,0,3599,3600,3601,2**53-1] if mode=='elapsed-or-stop' else [None]
            seen=set()
            for v,s in product(product([False,True,None],repeat=len(terms)),samples):
                facts=dict(zip(terms,v))
                a=fresh.compare(head,ticket,facts,s)
                require(a==check.compare(head,ticket,facts,s) and a['status']==[expected(mode,v,s)])
                require(a['receipt']not in seen)
                seen.add(a['receipt'])
                require(not a['permissions'] and not a['audience'] and
                        all(a[x] is None for x in ('writer','effect','eligibility','activation','priority','ending')))
                stats['cases']+=1
            reject(fresh.compare,'1'*64,ticket,facts)
            reject(fresh.compare,head,ticket,dict(facts,extra=True))
            reject(fresh.compare,head,dict(ticket,permissions=['grant']),facts)
            if terms:
                reject(fresh.compare,head,ticket,{})
                reject(fresh.compare,head,ticket,{t:1 for t in terms})
            for bad in (-1,True,1.0,'1',2**53):reject(fresh.compare,head,ticket,facts,bad)
            if mode!='elapsed-or-stop':reject(fresh.compare,head,ticket,facts,0)
    require(stats['outcomeMarkers']==7 and stats['markers']==25 and sum(modes.values())==23)
    require(stats['heldConditions']==312 and len(held)==270 and stats['missingTargets']==102)
    print('PASS',X.EDITION,dict(stats),'remaining contexts',len(held))
    print('Readings',dict(modes),'activation 0 grants 0')
if __name__=='__main__':
    try:run()
    except Exception as err:
        print('FAIL',type(err).__name__,[f.lineno for f in traceback.extract_tb(err.__traceback__)])
        sys.exit(1)
