"""Compare the timing layer to the independently stored original observations."""
from pathlib import Path
from collections import Counter
import sys,json,traceback
sys.path[:0]=[str(Path(__file__).resolve().parents[2]/'campaign/production-source')]
import delayed_context37 as D
from atlas import g,require

def main():
    d=D.verified();require(d==D.build())
    old=D.A.source();rev=d['revision']
    ticks={t['id']:t for t in old['times']}
    marks={g.checksum(['cue-delayed',m['unit'],m['id']]):m for m in old['markers'] if m['kind']=='delayed'}
    require(d['rows'].keys()==marks.keys())
    head=g.checksum(['fixture',1]);other=g.checksum(['fixture',2])
    editor=D.R.Editor(rev);first=D.Editor(rev);restored=D.Editor(rev)
    counters=Counter();kinds=Counter()
    def deny(f,*a):
        try:f(*a)
        except ValueError:counters['denied']+=1;return
        raise AssertionError
    for group in {r['group']for r in d['rows'].values()}:
        raw=editor.export('source',group)
        deny(first.bind,raw,'story',group,head)
        deny(first.bind,raw,'source',(group+1)%25,head)
        deny(first.bind,raw+b' ','source',group,head)
        ref=first.bind(raw,'source',group,head);again=restored.bind(raw,'source',group,head)
        changed=first.bind(raw,'source',group,other)
        keys={g.checksum([D.R.J.E.B.BUNDLE,rev,'source',group,k]):k for k,r in d['rows'].items() if r['group']==group}
        for t in ref.offers():
            k=keys.pop(t['token']);entry=marks[k];r=d['rows'][k]
            mode=t['clock'];n=t['occurrence'];kinds[r['lane']]+=1
            require(r['proof']['proof']['allOptical'] and not r['permissions'] and not r['audience'])
            if mode=='document':
                checks=[(None,'citation')]
                deny(ref.compare,t,mode,n,0)
            elif mode=='recurrence':
                checks=[(True,'observed'),(False,'absent'),(None,'pending')]
                deny(ref.compare,t,mode,n,1)
            else:
                if mode in ('round','second'):
                    q,=entry['times'];v=ticks[q];require(v['evidence']['start']==entry['evidence']['start'])
                    anchor=v['amount']['ticks'];require(v['amount']['clock']==mode)
                    deny(ref.compare,t,mode,n,-1);deny(ref.compare,t,mode,n,2**53)
                else:
                    anchor=0
                    deny(ref.compare,t,mode,n,-2);deny(ref.compare,t,mode,n,2)
                checks=[(anchor-1,'before'),(anchor,'at'),(anchor+1,'after'),(None,'pending')]
                deny(ref.compare,t,mode,n,False)
            for value,want in checks:
                result=ref.compare(t,mode,n,value)
                require(result['state']==want and result['writer'] is result['activation'] is None)
                require(not result['permissions'] and not result['audience'])
                require(again.compare(json.loads(g.encode(t)),mode,n,value)==result);counters['reopens']+=1
            deny(ref.compare,t,'unrelated',n,None)
            deny(ref.compare,t,mode,'later',None)
            deny(ref.compare,dict(t,permissions=['schedule']),mode,n,None)
            deny(changed.compare,t,mode,n,None)
        require(all(d['rows'][k]['lane']=='unresolved'for k in keys.values()))
        kinds['unresolved']+=len(keys)
    require(kinds=={'elapsed':10,'turn-start':7,'turn-end':4,'document':8,'recurrence':4,'unresolved':6})
    print('PASS',D.DIGEST,'39 original cues. 10 exact elapsed boundaries, 11 turn references, 4 recurring clauses, 8 document references.')
    print('PASS',counters['reopens'],'reopened comparisons,',counters['denied'],'refusals. Separate clock domains. A nearby duration does not become a new delay.')
    print('HOLD 6 unclassified. All 39 remain outside the scheduler. No new activation, recipients, faction authority, costs or timing policy.')
if __name__=='__main__':
    try:main()
    except Exception as e:
        print(type(e).__name__,[(t.name,t.lineno)for t in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
