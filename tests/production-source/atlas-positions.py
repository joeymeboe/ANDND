"""Author the pinned comparison overlays after two independent raster checks."""
import sys,json
from pathlib import Path
from collections import Counter
from copy import deepcopy
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
from atlas import g,get,L,require,publish,trusted
from atlas_positions import compile_positions,CLAIMS,CLAUSES
from atlas_clauses import assemble,compare
V2='7faaeb8474ce229928bc9eca2c1b5bc74932dcf97e599bb66f3e2cb01488af4b'
def audit():
    units,layout,_=L.inputs()
    claims=trusted('atlas-claims',CLAIMS)
    d=assemble()
    require(g.checksum(d)==CLAUSES)
    remaining={x['id']:x for x in claims['markers'] if x['kind']=='condition'}
    totals=Counter()
    for branch in d['branches']:
        m=remaining.pop(branch['marker'])
        k=branch['unit']; text=units[k]['text']
        require(m['unit']==k and text[m['offset']:m['end']].lower()==branch['operator'])
        a,b=m['span']
        # The two original spans and operator must cover every letter and digit.
        fragments=[]
        for key in ('when','consequence'):
            part=branch[key]
            i,j=part['span']
            require(a<=i<j<=b and g.sha256(text[i:j].encode()).hexdigest()==part['hash'])
            fragments.append((i,j))
        fragments.append((m['offset'],m['end']))
        fragments.sort()
        require(all(left[1]<=right[0] for left,right in zip(fragments,fragments[1:])))
        require(L.clean(''.join(text[i:j] for i,j in fragments))[0]==L.clean(text[a:b])[0])
        pair={'if':['absence','result'],'unless':['result','exception'],'until':['continuation','expiry'],
              'only when':['exclusion','additional-requirements']}[branch['operator']]
        for flag,expected in zip([False,True],pair):
            require(compare(branch,flag)=='inspect-'+expected)
            totals['polarityChecks']+=1
        require(compare(branch,None)=='pending')
        for bad in (0,1,'true','false',[],{}):
            try:compare(branch,bad)
            except ValueError:totals['refusals']+=1
            else:raise AssertionError
        totals['isolatedClauses']+=1
    for exception in d['exceptions']:
        remaining.pop(exception['marker'])
        totals['heldClauses']+=1
    require(not remaining)
    for candidate in d['terminals']:
        u=units[candidate['unit']]
        i,j=candidate['span']
        require('story.ending' in u['flags'] and candidate['permission']=='withheld')
        require(g.sha256(u['text'][i:j].encode()).hexdigest()==candidate['hash'])
        totals['outcomeSentences']+=1
    publish('atlas-clauses',d)
    if '--stored' in sys.argv:
        loc=trusted('atlas-positions',V2)
    else:
        loc=compile_positions(d)
    require(g.checksum(loc)==V2)
    held={m['unit']:m for m in claims['markers'] if not m['location']}
    require(len(held)==1)
    for unit,body in loc['pages'].items():
        require(body['pin']==units[unit]['pin'])
        totals['adjustedSheets']+=body['shifted']
        for ref in body['spans']:
            require(ref['state']=='located')
            for pair in ref['lines']:
                require(len(pair)==2)
                for scan in pair:
                    x,y,r,b=scan['pixels']
                    require(0<=x<r and 0<=y<b and scan['contrast']>=10)
                totals['linePairs']+=1
            totals['positioned']+=1
            if unit in held and (ref['kind'],ref['offset'])==('dependency',held[unit]['offset']):
                del held[unit]
    require(not held and len(loc['pages'])==215 and totals['positioned']==2526)
    publish('atlas-positions',loc)
    print('PASS',json.dumps(dict(totals,sheets=len(loc['pages']),authoredEffects=0),sort_keys=True))
if __name__=='__main__':
    try:audit()
    except Exception as exc:
        import traceback
        print('STOP',type(exc).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(exc.__traceback__)])
        sys.exit(1)
