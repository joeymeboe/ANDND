"""Independent counts and private evidence binding for the actor contract index."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import argparse
import json
import re
import sys
import traceback

ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT),str(ROOT/'campaign'/'production-source')]
import actor_requirements as c
from actor_requirements import A,L,r,g,require

PIN='42af216c46163b88ee96ddff1d155738ba4bcc9e4c3a333aa8b355fb6f9eb100'
def check(record):
    require(sha256(g.encode(record)).hexdigest()==PIN)

def span(unit,proof):
    text=unit['text'][proof['start']:proof['end']]
    require(proof['pin']==unit['pin'] and text and proof['digest']==sha256(text.encode()).hexdigest())
    return text

def run():
    packet=c.build()
    check(packet)
    require(packet==A.trusted('actor-contracts-v1',PIN))
    units,_,_=L.inputs()
    prior=A.trusted('roster-v2',c.ROSTER)
    data=A.trusted('actor-fields-v1',c.SOURCE)
    extras=A.trusted('actor-lines-v1',c.LINES)
    markers=A.trusted('atlas-claims',c.CLAIMS)['markers']
    old={q['id']:q for q in prior['profiles']}
    base={q['owner']:q for q in data['profiles']}
    contracts=packet['contracts']
    counts=Counter()
    claimed=set()
    for row in packet['profiles']:
        key=row['owner']
        profile=old.pop(key)
        parent=base.pop(key)
        unit=units[profile['unit']]
        require(row['source']==r.seal(profile) and row['scope']==profile['evidence'])
        require(not row['production'] and row['review']=='required')
        body=span(unit,row['scope'])
        counts['charactersCompared']+=len(body)
        a,b=row['scope']['start'],row['scope']['end']
        cursor=a
        for f in row['fragments']:
            bounds=f['span']
            text=span(unit,bounds)
            require(bounds['start']==cursor and cursor<bounds['end']<=b)
            cursor=bounds['end']
            expected=set()
            for group,forms in c.CUES.items():
                # Check one phrase at a time and independently discard terms
                # nested inside a longer phrase in the same review dimension.
                hits={(m.start()+bounds['start'],m.end()+bounds['start']) for phrase in forms
                      for m in re.finditer(r'(?<!\w)'+re.escape(phrase)+r'(?!\w)',text,re.I)}
                expected.update((group,l,h) for l,h in hits if not any((i,j)!=(l,h) and i<=l and h<=j for i,j in hits))
            for hit in f['hits']:
                proof=hit['proof']
                require(span(unit,proof).lower() in c.CUES[hit['role']])
                expected.remove((hit['role'],proof['start'],proof['end']))
                counts['triageCues']+=1
            require(not expected)
        require(cursor==b)
        expected={r.seal(m):m for m in markers if m['unit']==profile['unit'] and a<=m['offset']<b}
        for edge in row['links']:
            m=expected.pop(edge['proof'])
            require(edge['proof'] not in claimed and edge['state']=='contained' and m['kind']==edge['kind'])
            require(span(unit,edge['interval'])==unit['text'][slice(*m['span'])])
            claimed.add(edge['proof'])
        require(not expected)
        bindings={r.seal(q):'ability' for q in parent['scores']}
        bindings.update({r.seal(q):q['kind'] for q in parent['features']})
        for k in ('passive','resistance'):
            if profile[k]:bindings[r.seal(profile[k])]=k
        for extra in extras['records']:
            if extra['owner']==key:
                for f in extra['additions']:
                    bindings[r.seal(dict(source=r.seal(extra),value=f))]=f['kind']
        for rec in row['contracts']:
            kind=bindings.pop(rec['proof'])
            value=contracts[kind]
            require(kind==rec['kind'] and rec['contract']==r.seal([value[k] for k in c.DIMENSIONS]))
            require(set(value)==set(c.DIMENSIONS) and value['owner'] in ('rules','actors'))
        require(not bindings)
        holds={r.seal(t):t for t in parent['holds']}
        for hold in row['holds']:
            original=holds.pop(hold['proof'])
            require(hold['status']=='held' and hold['supplements']==[r.seal(q) for q in extras['records']
                       if q['owner']==key and q['kind']==original['kind']])
        require(not holds)
    require(not old and not base and len(claimed)==79)
    for change in ('owner','contracts','scope','review','production','holds','links','fragments','source'):
        stub={**packet,'profiles':[{**packet['profiles'][0],change:None},*packet['profiles'][1:]]}
        try:check(stub)
        except ValueError:counts['refusals']+=1
        else:raise RuntimeError()
    for change in ('permissions','parents','contracts','format','authority'):
        try:check({**packet,change:['play']})
        except ValueError:counts['refusals']+=1
        else:raise RuntimeError()
    return {**c.summary(packet),**counts}

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--evidence',action='store_true')
    args=parser.parse_args()
    try:
        text=json.dumps(run(),indent=2,sort_keys=True)+'\n'
        if args.evidence:
            path=ROOT/'evidence'/'production'/'21'/'actor-contracts.log'
            if path.exists():require(path.read_text()==text)
            else:path.write_text(text)
        print(text)
    except Exception as err:
        location=[(frame.name,frame.lineno) for frame in traceback.extract_tb(err.__traceback__)]
        raise SystemExit('Actor contracts failed: '+type(err).__name__+' '+str(location)) from None
