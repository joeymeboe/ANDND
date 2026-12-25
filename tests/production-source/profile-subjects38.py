"""Verify new references from the actor fragments independently. No actor names or page output."""
from collections import Counter
from pathlib import Path
import sys,traceback,json
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root)]
import profile_subjects38 as P
from atlas import g,require,L

def run():
    u,l,_=L.inputs();d=P.verified();require(P.build()==d)
    rev=l['revision'];a=P.Directory(rev);b=P.Directory(rev);left=a.pending()
    prior,cast,titles,batches,_=P.B.inputs()
    core,=[p for p in cast['profiles']if p['id']==d['owner']]
    title=titles[core['id']]
    require(g.checksum(core)==d['prior'] and core['category']=='individual' and d['heading']['visual']==title['visual'])
    require(len(set(p['pixels']for p in d['heading']['crops']))==2 and len(d['heading']['page'])==2)
    require(b.pending()==left and len(left)==798 and not left.keys()&d['rows'].keys())
    counts=Counter()
    def deny(*args):
        try:a.inspect(*args)
        except ValueError:counts['refused']+=1;return
        raise AssertionError
    k=core['unit'];s=u[k]['text'];name=title['title'].split()[0]
    for x,t,old in batches[k]:
        if t in d['held']:
            require(t in left);deny('editor',t,k,d['owner'])
        if t not in d['rows']:continue
        r=d['rows'][t];start=x['start'];end=x['end'];q=r['subject']
        require(r['source']==g.checksum(x) and g.checksum(old)==r['previous'])
        require(s[start:end]==name and x['candidates']==[core['id']] and x['second'] and x['pattern']=='short')
        require(q['start']==start and q['proof']['allOptical'] and q['end']>end)
        require(core['evidence']['start']<=start<q['end']<=core['evidence']['end'])
        z=a.inspect('editor',t,k,core['id'])
        require(z==b.inspect('editor',t,k,core['id']) and not z['permissions'] and
                all(z[key]is None for key in ('speaker','appearance','activation','shared')))
        deny('editor',t,k,'other');deny('editor',t,'other',core['id']);deny('speaker',t,k,core['id'])
        counts['reopened']+=1
    require(counts['reopened']==len(d['rows'])==9)
    print('PASS',P.DIGEST,json.dumps(counts,sort_keys=True))
    print('HOLD',len(left),'actor mentions',json.dumps(Counter(r['reason']for r in left.values()),sort_keys=True))
    print('Profile only. Text discrepancy retained. No speaker, activation, assignment, or placement changes.')
if __name__=='__main__':
    try:run()
    except Exception as ex:
        print('Failure',type(ex).__name__,[(s.name,s.lineno)for s in traceback.extract_tb(ex.__traceback__)])
        raise SystemExit(1)
