"""Cold-clock comparisons on the withheld guide. No enrollment or play."""
from collections import Counter
import sys,traceback
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'campaign/production-source'))
import clock_folios41 as X
from atlas import g,L,require

def run():
    _,l,_=L.inputs()
    rev=l['revision']
    data=X.verified(rev)
    require(X.build()==data)
    admin=X.D.R.Editor(rev)
    earlier=X.D.Editor(rev)
    current=X.Editor(rev)
    restored=X.Editor(rev)
    head=g.checksum(['clock',41])
    stats=Counter()
    tokens=set()
    def reject(fn,*args):
        try:fn(*args)
        except ValueError:stats['refusals']+=1;return
        raise AssertionError
    for n in sorted({v['group']for v in X.D.verified()['rows'].values()}):
        raw=admin.export('source',n)
        prior=earlier.bind(raw,'source',n,head)
        new=current.bind(raw,'source',n,head)
        fresh=restored.bind(raw,'source',n,head)
        require(new.offers()==fresh.offers())
        reject(current.bind,raw,'app',n,head)
        for t in prior.offers()+new.offers():
            require(t['token']not in tokens)
            tokens.add(t['token'])
        for t in new.offers():
            mode=t['mode']
            stats[mode]+=1
            def compare(obs,status):
                r=new.compare(head,t,obs)
                require(fresh.compare(head,t,obs)==r and r['status']==status)
                require(not r['permissions'] and not r['audience'] and all(r[k]is None for k in
                     ('writer','activation','clock','report','priority')))
                stats['comparisons']+=1
            reject(new.compare,'a'*64,t,None)
            reject(new.compare,head,dict(t,permissions=['enroll']),None)
            reject(new.compare,head,t,1)
            if mode in ('object','document'):
                compare(None,'not-temporal')
                reject(new.compare,head,t,False)
            elif mode=='duration':
                p=t['period']
                make=lambda started,faces,elapsed,early:dict(started=started,faces=faces,elapsedSeconds=elapsed,early=early)
                for state in [None,False]:
                    compare(make(state,None,None,None),'absent' if state is False else 'pending')
                    reject(new.compare,head,t,make(state,None,0,None))
                for i in range(1,p['sides']+1):
                    faces=[i]*p['count']
                    seconds=3600*i*p['count']
                    for early in [True,False,None]:
                        for elapsed in [None,0,seconds-1,seconds,seconds+1]:
                            expected='stop-reference' if early or elapsed in (seconds,seconds+1) else (
                                'before' if early is False and elapsed is not None else 'pending')
                            compare(make(True,faces,elapsed,early),expected)
                compare(make(True,None,0,True),'stop-reference')
                compare(make(True,None,0,False),'pending')
                for f in [[],[True],[0],[p['sides']+1],faces+[1]]:reject(new.compare,head,t,make(True,f,0,False))
                for e in [-1,0.5,True,2**53]:reject(new.compare,head,t,make(True,faces,e,True))
                reject(new.compare,head,t,make(True,faces,0,1))
            else:
                for value,expected in [(None,'pending'),(True,'observed'),(False,'absent')]:
                    compare(value,expected)
                reject(new.compare,head,t,'true')
    require(len(tokens)==39 and len(data['rows'])==6)
    print('PASS 39 distinct citations, 6 supplemental',dict(stats),'new segments',sum(len(x['proof'])for x in data['rows'].values()))
    print('HOLD no actor assignment, schedule, enrollment, report, authority or campaign effect')
if __name__=='__main__':
    try:run()
    except Exception as err:
        print('FAIL',type(err).__name__,[f.lineno for f in traceback.extract_tb(err.__traceback__)])
        sys.exit(1)
