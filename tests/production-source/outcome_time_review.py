"""Reconcile every prior timing hold. Print only aggregate diagnostics."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json
import sys

root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root)]
import outcome_time_review as t


def verify_alternate(r, text, inventory):
    other=r['alternate']
    assert other['inventory']==inventory['units'][r['unit']]
    scan=t.checked(t.FOLDER/(r['unit']+'.json'),other['inventory'])
    assert scan['permissions']==[] and scan['unit']==r['unit']
    words=scan['layers'][0]['words']
    i,j=other['span']
    run=words[i:j]
    assert len(run)==j-i and t.seal(run)==other['proof']
    e=r['evidence']
    amount=text[e['start']:e['end']].lower().split()
    tokens=[w[5].lower().rstrip('.,;:') for w in run]
    if other.get('operator'):
        assert min(w[4] for w in run)>=85
        assert tokens=={'history':amount+['ago'], 'interval':['for']+amount,
                        'lookback':['past']+amount,'per-occurrence':['for']+amount+['every']}[r['relation']]
        assert r['proof']['proof']['allOptical']
        return 'operator'
    assert len(run)==4 and min(w[4] for w in run)>=80
    assert len({tuple(w[6:]) for w in run})==1
    assert tokens[0]==f"{r['dice']}d{r['sides']}"
    assert sum(w[5].lower()==tokens[0] for w in words)==1
    assert tokens[1:]==['+']+amount and int(tokens[2])==r['plus']
    pre=text[r['proof']['start']:e['start']].lower().split()
    assert pre[-1]=='+' and t.seal(pre[-2])==other['glyph']
    assert pre[-2].translate(str.maketrans('lio','110'))==tokens[0]
    return 'formula'


def face_sets(row):
    if 'value' in row:
        yield (),row['value']
        return
    n,s=row['dice'],row['sides']
    for total in range(n,n*s+1):
        full,left=divmod(total-n,s-1)
        faces=(s,)*full+((left+1,) if left else ())
        faces+=(1,)*(n-len(faces))
        assert sum(faces)==total
        yield faces,total+row['plus']


def verify():
    checks=Counter()
    def denied(fn,*args):
        try:
            fn(*args)
        except ValueError:
            checks['refusals']+=1
        else:
            raise AssertionError('unreviewed comparison')
    data=t.compile_rows()
    assert t.publish(data)==t.REVIEW
    raw=(t.BASE/'outcome-time-review.json').read_bytes()
    idx=t.Comparisons(raw,data['revision'])
    denied(t.Comparisons,raw,data['revision']+'!')
    denied(t.Comparisons,raw+b' ',data['revision'])
    denied(t.Comparisons,t.encode(dict(data,permissions=['altered'])),data['revision'])
    denied(t.publish,dict(data,authority='altered'))
    prior=t.checked(t.FOLDER/'timing.json',t.PINS['timing'])
    base=t.checked(t.BASE/'outcome-sources.json',t.PINS['outcome-sources'])
    inventory=t.checked(t.FOLDER/'inventory.json',t.INVENTORY)
    units,layout,_=t.L.inputs()
    records={r['id']:r for r in base['times']}
    active=set(prior['prior'])|set(prior['approved'])
    assert data['revision']==layout['revision']==prior['revision']==base['revision']
    rows=data['rows']
    assert len(active)==65 and len(records)==144 and set(rows)==set(prior['held'])==set(records)-active
    for key in active:
        r=records[key]
        denied(idx.compare,key,r['region'],r['unit'],'second',0)
    kinds=Counter(r['kind'] for r in rows.values())
    reasons=Counter(r['reason'] for r in rows.values() if r['kind']=='held')
    clocks=Counter(r['clock'] for r in rows.values() if r['kind']=='amount')
    assert kinds=={'amount':37,'anchor':27,'held':14,'alias':1}
    assert reasons=={'ambiguous-noun':5,'no-operator':3,'approximate':3,
                     'number-agreement':1,'calendar-qualifier':1,'alignment':1}
    assert clocks=={'second':31,'month':3,'round':3}
    for key,r in rows.items():
        origin=records[key]
        assert t.seal(origin)==r['source'] and r['evidence']==origin['evidence']
        scope=(key,r['region'],r['unit'])
        assert scope[1:]==(origin['region'],origin['unit'])
        text=units[r['unit']]['text']
        e=r['evidence']
        assert sha256(text[e['start']:e['end']].encode()).hexdigest()==e['digest']
        assert e['pin']==units[r['unit']]['pin']
        if r['kind']=='held':
            assert 'proof' not in r and 'alternate' not in r
        else:
            p=r['proof']
            assert p['start']<=e['start']<e['end']<=p['end']
            assert sha256(text[p['start']:p['end']].encode()).hexdigest()==p['pin']
            assert p['proof']['allOptical'] or 'glyph' in r['alternate']
            if 'alternate' in r:
                checks[verify_alternate(r,text,inventory)]+=1
        if r['kind']!='amount':
            denied(idx.compare,*scope,'second',0)
        if r['kind']!='anchor':
            denied(idx.contrast,*scope,'','named',0)
        if r['kind']!='alias':
            denied(idx.alias,*scope)
        if r['kind']=='held':
            continue
        if r['kind']=='alias':
            earlier=idx.alias(*scope)
            assert earlier=={'existing':r['existing'],'permissions':[]} and r['existing'] in active
            old=records[r['existing']]
            assert old['unit']==r['unit'] and old['region']==r['region'] and old['amount']['clock']=='second'
            assert old['evidence']['end']+2==e['start']
            denied(idx.alias,key,r['region']+'!',r['unit'])
            continue
        if r['kind']=='anchor':
            name=text[e['start']:e['end']].lower().split()[-1]
            assert r['anchor']==t.seal(name)
            at='next' if r['next'] else 'named'
            for position in (-1,0,1):
                out=idx.contrast(*scope,r['anchor'],at,position)
                assert out==dict(position=position,relation=r['relation'],occurrence=at,permissions=[])
                checks['contrasts']+=1
            denied(idx.contrast,*scope,r['anchor']+'!',at,0)
            denied(idx.contrast,*scope,r['anchor'],'named' if r['next'] else 'next',0)
            denied(idx.contrast,*scope,r['anchor'],at,True)
            denied(idx.contrast,*scope,r['anchor'],at,-2)
            denied(idx.contrast,key,r['region'],r['unit']+'!',r['anchor'],at,0)
            continue
        m=t.FIXED.fullmatch(text[e['start']:e['end']])
        name=m['unit'].lower()
        clock='second' if name not in ('month','round') else name
        assert clock==r['clock']
        factor={'week':7*24*3600,'day':24*3600,'hour':3600,'minute':60}.get(name,1)
        assert factor==r['scale']
        if 'value' in r:
            raw_n=m['count'].lower()
            assert r['value']==(int(raw_n) if raw_n.isdigit() else t.NUMBERS[raw_n])
        elif 'alternate' not in r:
            assert m['count'].lower()==f"{r['dice']}d{r['sides']}" and r['plus']==0
        for faces,value in face_sets(r):
            for position in (-1,0,1):
                relation=r['relation']
                expected={'minimum':position!=-1,'above':position==1,'history-above':position==1,
                          'history-below':position==-1, 'below':position==-1}.get(relation)
                result=idx.compare(*scope,clock,value*factor+position,faces)
                assert result==dict(relation=relation,position=position,qualifies=expected,permissions=[])
                checks['comparisons']+=1
        denied(idx.compare,key,r['region']+'!',r['unit'],clock,0,faces)
        denied(idx.compare,key,r['region'],r['unit']+'!',clock,0,faces)
        for wrong in {'month','round','second'}-{clock}:
            denied(idx.compare,*scope,wrong,0,faces)
        for invalid in (True,-1,2**53,1.0):
            denied(idx.compare,*scope,clock,invalid,faces)
        denied(idx.compare,*scope,clock,0,faces+(1,))
        denied(idx.compare,*scope,clock,0,list(faces))
        if 'dice' in r:
            denied(idx.compare,*scope,clock,0)
            for wrong in (True,0,r['sides']+1):
                denied(idx.compare,*scope,clock,0,faces[:-1]+(wrong,))
            checks['rolled']+=1
    assert checks['formula']==checks['operator']==4 and checks['rolled']==6
    assert checks['contrasts']==81
    return dict(reviewed=len(rows),prior=len(active),duplicateAmounts=0,counts=kinds,reasons=reasons,
                clocks=clocks,checks=checks,permissions=0,liveCalls=0)


if __name__=='__main__':
    if not __debug__:
        raise SystemExit('Assertions required')
    try:
        print(json.dumps(verify(),sort_keys=True))
    except Exception as exc:
        cursor=exc.__traceback__
        lines=[]
        while cursor:
            lines.append(cursor.tb_lineno)
            cursor=cursor.tb_next
        print(type(exc).__name__,lines,file=sys.stderr)
        raise SystemExit(1) from None
