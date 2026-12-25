"""Independent role, adjacency and receipt checks of the current map register."""
from collections import Counter
from copy import deepcopy
from pathlib import Path
import sys
import traceback
HERE=Path(__file__).resolve()
sys.path[:0]=[str(HERE.parents[2]/'campaign/production-source'),str(HERE.parents[2])]
from atlas_identities import inputs, key
import connection_panels as c

def run():
    auditor=c.Check()
    records,_,_,inventory=inputs()
    routes={key('route',r['id']):r['data'] for r in records if r['kind']=='route'}
    refs={key('place',r['target']):r for r in inventory if r['kind']=='map-key'}
    panel=c.document()
    source=c.source_index()
    d=auditor._d
    counts=Counter()
    def deny(fn,*args):
        try:fn(*args)
        except ValueError:counts['rejected']+=1
        else:raise AssertionError('missing refusal')
    assert set(d['placements'])==refs.keys() and len(refs)==57
    frames={}
    for name,row in refs.items():
        tag,=[tag for tag,entry in source['approved'].items() if entry['kind']=='plan-key' and
              tag.split('.')[1].casefold()==row['observed'].casefold()]
        info=panel['references'][tag]
        marks=info['observations']
        assert [c.seal(v) for v in marks]==d['placements'][name]['marks']
        assert row['unit']==info['unit']
        for obs in marks:
            f=panel['frames'][obs['frame']]
            assert f['measured'] is False and not f['permissions']
            assert tag in f['keys'] and all(abs(obs['local'][i]+f['crop'][i]-obs['pixel'][i])<1e-5 for i in (0,1))
            assert frames.setdefault(name,obs['frame'])==obs['frame']
            counts['marks']+=1
    tickets=[]
    groups=set()
    for link,r in routes.items():
        a,b=key('place',r['start']),key('place',r['end'])
        sides=d['endpoints'][link]['ends']
        assert [v['place'] for v in sides]==[a,b]
        if a in frames and b in frames:
            counts['paired']+=1
            counts['cross']+=frames[a]!=frames[b]
            groups.add(tuple(sorted([frames[a],frames[b]])))
        for i in (0,1):
            receipt=auditor.issue(link,i)
            assert auditor.verify(receipt)==receipt and not receipt['permissions']
            assert receipt['pair']!=auditor.issue(link,1-i)['pair']
            tickets.append(receipt)
            for k in receipt:
                deny(auditor.verify,dict(receipt,**{k:'other'}))
    assert len(tickets)==144 and auditor.compare(tickets)==(set(),set())
    deny(auditor.compare,tickets[1:]+[tickets[1]])
    deny(auditor.compare,[dict(tickets[0],side=True)])
    for name in refs:
        # A local placement revision invalidates both ends of each incident
        # link. It cannot refresh another link's independent evidence.
        altered=deepcopy(tickets)
        expected=set()
        for ticket in altered:
            r=routes[ticket['link']]
            ends=[key('place',r[v]) for v in ('start','end')]
            if name not in ends:continue
            ticket['marks'][ends.index(name)^ticket['side']]='earlier'
            expected.add((ticket['link'],ticket['side']))
        assert auditor.compare(altered)==(set(),expected)
        counts['stale']+=len(expected)
    missing,stale=auditor.compare(tickets[:-1])
    assert len(missing)==1 and not stale
    assert counts['paired']==46
    print('PASS 57 exact assigned identities,',counts['marks'],'retained marks across',len(set(frames.values())),
          'frames. 46 candidate routes with two keyed ends,',counts['cross'],'between different frames.')
    print('PASS 144 directional receipts.',counts['stale'],'incident directional changes found over 57 local substitutions.',
          counts['rejected'],'altered or duplicate records rejected. A missing endpoint pair remained absent.')
    print('LIMIT A frame is a citation only. No seat chosen from repeated marks, no actor placed and no actual route enabled.')

if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__) if 'connection_panels' in x.filename])
        raise SystemExit(1)
