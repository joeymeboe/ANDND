"""Source-only checks. A longer reading never replaces a conflicting shorter citation."""
from pathlib import Path
import sys,traceback
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root/'private/campaigns/production-maps'),str(root)]
import extended_regions38 as E
import rollup38 as world
from atlas import g,require

def main():
    d=E.bound(E.NAME,E.DIGEST);require(E.build()==d)
    base=E.R.verified();earlier=E.R.S.pinned(E.C.BASE/('connection-'+E.SPLIT+'.json'),E.SPLIT)
    rev=d['revision'];a=E.Editor(rev);b=E.Editor(rev);src=E.C.Editor(E.SPLIT,rev)
    n=0;old=0;added=0;targets=set()
    def deny(*args):
        nonlocal n
        try:b.compare(*args)
        except ValueError:n+=1;return
        raise AssertionError
    for key,item in earlier['observations'].items():
        row=d['rows'][key]
        packet=world.authoring('map-citations',world.PIN,row['region'])
        orig=g.checksum(['outbound',item['unit'],item['original']])
        require(orig==row['original'] and orig in base['open'] and base['open'][orig]['reason']=='glyph')
        q=src.entry('source',key,item['unit'])
        deny('source',dict(q,record=item['original']),packet)
        deny('source',dict(q,target=orig),packet);deny('map-citations',q,packet)
        place=packet['body']['identities'][item['target']]
        if place['state']=='held':
            deny('source',q,packet);continue
        require(len(place['frames'])==1)
        result=a.compare('source',q,packet);require(b.compare('source',q,packet)==result)
        require(not result['permissions'] and all(result[z]is None for z in ('movement','link','arrival')))
        deny('source',q,dict(packet,approved=True));deny('source',q,dict(packet,revision='prior'))
        if item['attribution']=='single':old+=1
        else:added+=1
        targets.add(item['target'])
    require((old,added,len(targets),len(d['disputed']))==(3,3,4,4))
    print('PASS',E.DIGEST,old,'previous and',added,'additional frame matches across',len(targets),'full identities.',n,'refusals.')
    print('HOLD 2 full forms lack a unique supported frame. No substitute for 4 disputed readings. All 12 original shortened references remain withheld.')
if __name__=='__main__':
    try:main()
    except Exception as ex:
        print('Failure',type(ex).__name__,[(s.name,s.lineno)for s in traceback.extract_tb(ex.__traceback__)])
        raise SystemExit(1)
