"""Check every archived obligation surrounding the five unmatched links."""
from collections import Counter
from itertools import product
from pathlib import Path
import sys,traceback
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'campaign/production-source'))
import decision_folios41 as X
from atlas import require,g,L

def run():
    _,l,_=L.inputs()
    rev=l['revision']
    new=X.verified(rev)
    require(X.build()==new)
    source=X.D.R.Editor(rev)
    reviewer=X.Reviewer(rev)
    cold=X.Reviewer(rev)
    history=X.J._read(X.S.MATRIX)['rows']
    recorded=X.J._read(X.S.COVERAGE)['observations']
    book=X.S.book.read()['rows']
    current=X.current(rev)
    head=g.checksum(['check-alternatives',41])
    latest=lambda:head
    counts=Counter()
    summary=Counter()
    pending=set()
    def reject(fn,*args):
        try:fn(*args)
        except ValueError:counts['refused']+=1;return
        raise AssertionError
    seen=set()
    for key,group in current['groups'].items():
        n=int(key)
        summary.update(group['counts'])
        summary['withConditions']+=bool(group['counts']['heldConditions'])
        for e in group['issues'].values():
            if e['need']:pending.add(e['need']['receipt'])
        if not any(r['group']==n for r in new['rows'].values()):continue
        raw=source.export('source',n)
        original=reviewer.bind(raw,'source',n,latest)
        fresh=cold.bind(raw,'source',n,latest)
        require(original.offers()==fresh.offers())
        reject(cold.bind,raw,'actor',n,latest)
        reject(cold.bind,raw,'source',n,lambda:'')
        reject(cold.bind,raw+b' ','source',n,latest)
        for ticket in original.offers():
            lane=ticket['lane']
            row,=[r for r in new['rows'].values() if r['mode']==lane]
            case=row['case']
            require(row['group']==n and not row['permissions'] and row['activation'] is None)
            samples=original.observations(ticket)
            require(samples==fresh.observations(ticket))
            independent={}
            for i,r in history.items():
                if r['kind']not in ('missing-term','verdict','opt-out') or r['key'][0]!=case:continue
                require(r['expect']['context']==book[case]['conditions'])
                token=g.checksum([ticket['proof'],i,recorded[i],g.checksum(r)])
                independent[token]=(i,r)
            require(set(independent)=={s['observation'] for s in samples})
            counts['links']+=1
            counts['segments']+=len(row['evidence'])
            for sample in samples:
                i,r=independent[sample['observation']]
                require(i not in seen)
                seen.add(i)
                counts[r['kind']]+=1
                count=0
                for values in product([True,False,None],repeat=len(ticket['terms'])):
                    facts=dict(zip(ticket['terms'],values))
                    result=fresh.compare(ticket,sample,facts)
                    require(result==original.compare(ticket,sample,facts))
                    require(not result['permissions'] and all(result[k] is None for k in
                            ('ending','writer','activation','eligibility','decision','effect')))
                    require(result['disposition']==recorded[i])
                    if r['kind']=='verdict':
                        require((result['history']=='passed-check')==(r['expect']['total']>=r['expect']['dc']))
                    else:require(result['history']=={'missing-term':'denied','opt-out':'withdrawn'}[r['kind']])
                    inspect={'adjacent':None,'alternate':(True,False,False),'fallback':(False,True),
                             'modifier':(bool(r['key'][2]),),'passive':(False,)}[lane]
                    require((result['status']=='inspect')==(values==inspect))
                    require(bool(result['reference'])==(r['kind']=='verdict' and values==inspect))
                    if lane=='adjacent':require(result['status']=='separate-clause')
                    count+=bool(result['reference'])
                    counts['comparisons']+=1
                require(count==int(r['kind']=='verdict' and lane!='adjacent'))
                counts['references']+=count
                reject(fresh.compare,ticket,dict(sample,permissions=['grant']),facts)
                reject(fresh.compare,ticket,sample,{k:1 for k in ticket['terms']})
                reject(fresh.compare,ticket,sample,{})
                reject(fresh.compare,dict(ticket,lane='grant'),sample,facts)
                head='b'*64
                reject(fresh.compare,ticket,sample,facts)
                reject(fresh.observations,ticket)
                head=g.checksum(['check-alternatives',41])
    require(len(seen)==41 and counts['links']==5 and counts['references']==12)
    require(len(pending)==267 and summary['heldConditions']==309)
    print('PASS',X.EDITION,dict(counts))
    print('PASS',dict(summary),'remaining contexts',len(pending))
    print('HOLD separate clause and 6 observations. No permissions, changes to archived tests or writes.')
if __name__=='__main__':
    try:run()
    except Exception as err:
        print('FAIL',type(err).__name__,[f.lineno for f in traceback.extract_tb(err.__traceback__)])
        sys.exit(1)
