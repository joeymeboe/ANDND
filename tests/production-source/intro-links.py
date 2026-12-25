"""Compare the source and map ledgers in reverse using existing local proofs."""
from pathlib import Path
import sys,re
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'campaign/production-source'))
import intro_links as T
from atlas import L,require,g
from atlas_identities import inputs,key

def run():
    d=T.verified();require(T.build()==d)
    units,l,_=L.inputs();scene=d['scene']
    manifest=T.R.export('map-citations',l['revision'],scene)
    index=T.References(manifest,l['revision'],scene)
    placed={q['data']['key'].upper():key('place',q['id']) for q in inputs()[0] if q['kind']=='place'}
    applied=set();n=0;heads=0
    for ident,r in manifest['keys'].items():
        code=r['tag'].split('.')[-1].upper()
        for ticket in index.citations('map-citations',ident):
            k=ticket['citation'];ref=d['references'][k];text=units[ref['unit']]['text']
            require(placed[code]==ref['place'] and k not in applied and not ticket['permissions'])
            require(text[ref['start']:ref['end']].upper().endswith(code))
            require(all(pos['frame']==ticket['frame'] for pos in r['observations']))
            applied.add(k);heads+=int(ticket['heading'])
            index.check('map-citations',ident,ticket)
            for role,x,q in [('player',ident,ticket),('map-citations',ident,dict(ticket,permissions=['enter'])),
                        ('map-citations',next(i for i in manifest['keys'] if i!=ident),ticket)]:
                try:index.check(role,x,q)
                except ValueError:n+=1
                else:raise AssertionError
    require(applied==d['references'].keys() and len(applied)==50 and heads==29)
    marks={v['id']:v for v in T.P.trusted('atlas-claims',T.P.CLAIMS)['markers']}
    count=0
    for i,v in d['dependencies'].items():
        if not v['citation']:require(v['reason']=='outside');continue
        m=marks[i];r=d['references'][v['citation']];h=r['heading']
        require(r['unit']==m['unit'] and h and m['reason']=='ambiguous-anchor')
        src=units[m['unit']]['text'][m['offset']:m['end']]
        word=re.fullmatch(r'see area ([0-9]+)',src,re.I)[1]
        anchor=units[h['unit']]['text'][h['evidence']['text']['start']:]
        require(anchor.startswith(word+'.') and placed[word]==r['place'])
        count+=1
    require(count==6 and n==150 and len(d['held'])==1)
    print('PASS',T.DIGEST,'50 literal citations to exact assigned keys, 29 with additional exact heading support.')
    print('PASS 6 formerly ambiguous dependencies have both a local heading and one scoped key. 150 refusals.')
    print('HOLD one family reference without a single key and one outside dependency. Zero travel or visibility permissions.')

if __name__=='__main__':
    try:run()
    except Exception:sys.exit('Restricted citation check failed')
