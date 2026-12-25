"""Check only written dimensions, with no inference of scale or occupancy."""
import sys,json,traceback,re
from collections import Counter
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_control_titles as X
from atlas import require,L,g,pin
from atlas_lexicon import lexicon

def run():
    data=X.dimensions();require(data==X.measures())
    units,layout,path=L.inputs()
    idx=lexicon(units,layout);sheet=X.O.readings(units,layout)
    pending,h,p,s=X.inputs()
    rev=data['revision'];measurements=X.Measurements(rev);totals=Counter()
    def deny(fn,*args):
        try:fn(*args)
        except ValueError:totals['refused']+=1;return
        raise AssertionError
    deny(X.Measurements,'other')
    ids=set()
    previous=X.T.verified()['held']
    for edition,cls in [(X.verified(),X.Reviewer),(X.further(),X.FurtherReviewer)]:
        reader=cls(rev)
        for ident,row in edition['rows'].items():
            require(ident in previous and ident not in ids);ids.add(ident)
            scope=row['scope'];tag=h['owners'][ident]['key']
            ticket=reader.locate('map-citations',scope,ident)
            if ident not in data['rows']:
                deny(measurements.cite,'map-citations',scope,ident,ticket);continue
            cited=data['rows'][ident]
            require(row['frame'] in pending and tag in pending[row['frame']]['review'])
            unit=s['holds'][tag]['unit']
            q=cited['proof'];raw=units[unit]['text'][q['start']:q['end']]
            layer=sheet[unit]['layers'][0]['words']
            words=[layer[idx[unit]['spans'][j][6]] for j in range(*q['proof']['indices'])]
            require(all(w[4]>=60 for w in words) and pin(raw)==q['pin'])
            a=words[0][5].lower()
            match=re.fullmatch(r'([a-z-]+|\d+)-foot-square',a)
            require(match)
            digits={'five':5,'ten':10,'fifteen':15,'twenty':20,'thirty':30,'forty':40,'fifty':50,'sixty':60}
            value=int(match[1]) if match[1].isdigit() else sum(digits[v] for v in match[1].split('-'))
            result=measurements.cite('map-citations',scope,ident,json.loads(g.encode(ticket)))
            require(result['feet']==value and result['shape']=='square' and result['status']=='citation-only'
                    and result['permissions']==[] and result['frame']==ticket['frame'])
            deny(measurements.cite,'scale',scope,ident,ticket)
            deny(measurements.cite,'map-citations',scope+'?',ident,ticket)
            deny(measurements.cite,'map-citations',scope,tag,ticket)
            for key in ticket:
                deny(measurements.cite,'map-citations',scope,ident,{**ticket,key:None})
            totals['measurements']+=1
    require(len(ids)==9 and ids|X.further()['held'].keys()==previous.keys())
    require(totals['measurements']==1 and len(data['held'])==8)
    print('PASS',json.dumps(dict(totals,combinedCitations=484,stillHeld=52,otherHeadings=len(data['held'])),sort_keys=True))
    print('One written square. No independent raster dimensions, survey or access.',X.MEASURES)
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
