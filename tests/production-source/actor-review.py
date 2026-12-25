"""Reconcile profile source cells, cross-references and private rehearsal coverage.

A fresh Node process receives selected checkpoints by anonymous pipe only.
This runner never publishes text, profile keys, save data or source positions.
"""
from collections import Counter,defaultdict
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
from subprocess import Popen,PIPE,run
import argparse
import json
import os
import re
import sys
import traceback

ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT),str(ROOT/'campaign'/'production-source')]
import actor_registry as M
import actor_fields as F
import actor_optical as O
from actor_fields import A,g,r,require
from campaign.conversion.batches import SKILLS

PINS={
    'actor-lines-v1.json':'22a5ee45fd93cb7bd399781d10508636bdf38659a66ae860c42a32ce10733bb2',
    'actor-fields-v1.json':'6351945ec7439bda9a289a5b8c19ffdf950f7a5e7563795961a7e9204fae7ff9',
    'actor-sites-v1.json':'6942bf769e38aec26ae8602f52ce4f76e534f26c51e43b02ded700abe0ecc1a8'
}
def check_doc(raw,name):
    require(sha256(raw).hexdigest()==PINS[name])
    value=json.loads(raw)
    require(value['permissions']==[] and value['format']==1 and raw==g.encode(value))
    return value

def load(name):
    path=g.WORK/name
    r.private(path)
    return check_doc(path.read_bytes(),name)

def span(record,unit):
    a,b=record['start'],record['end']
    require(unit['pin']==record['pin'] and 0<=a<b<=len(unit['text']))
    literal=unit['text'][a:b]
    require(sha256(literal.encode()).hexdigest()==record['digest'])
    return literal

def expect_bad(fn):
    try:fn()
    except (ValueError,TypeError,KeyError,AssertionError):return 1
    raise RuntimeError('A bad control was accepted.')

def features(data,src,units):
    old=A.trusted('roster-v2',F.ROSTER)
    previous={row['id']:row for row in old['profiles']}
    require(len(previous)==len(data['profiles'])==18)
    totals=Counter()
    for row in data['profiles']:
        unit=units[row['unit']]
        prior=previous.pop(row['owner'])
        require(row['category']==prior['category'] and row['source']==r.seal(prior))
        known={}
        for score,old in zip(row['scores'],prior['scores'],strict=True):
            ability=score['ability']
            require(old['ability']==ability and ability not in known)
            raw=span(score['evidence'],unit)
            require(score['evidence']==old['evidence'] and raw[:3].lower()==ability)
            value=score['value']
            known[ability]=value
            require(len(score['images'])==4)
            evidence=defaultdict(set)
            for q in score['images']:
                if q['recognized']:
                    n,m=q['recognized']
                    require(value==n and 1<=n<=30 and m==n//2-5)
                    if q['confidence']>=60:evidence[q['renderer']].add(q['scale'])
                    totals['pairedReads']+=1
            require(score['confirmed']==(set(evidence)=={'poppler','pdfium'}))
            if old['score']:
                require(int(raw.split()[1])==value==old['score'] and not score['overlay'])
            else:
                require(score['overlay'] and score['confirmed'] and 5 in evidence['poppler'] and
                        not raw.split()[1].isnumeric() and bool(evidence['pdfium'] & {3,6}))
                printed=re.search(r'[+-]\d',raw)
                if printed:require(int(printed[0])==value//2-5)
                totals['overlayCandidates']+=1
                for renderer in ['poppler','pdfium']:
                    rows=[e for e in score['images'] if e['renderer']!=renderer]
                    require(F.agree(rows) is None)
                    totals['denials']+=1
                rows=deepcopy(score['images'])
                rows[-1]['recognized']=[20,5] if value!=20 else [8,-1]
                require(F.agree(rows) is None)
                totals['denials']+=1
        require(len(known)==6)
        rating=[f for f in row['features'] if f['kind']=='rating']
        require(len(rating)<=1)
        if rating:
            text=span(rating[0]['evidence'],unit).split()[1]
            n=int(text) if '/' not in text else 1
            require(n==rating[0]['band'])
            bonus=next(pb for cap,pb in [(4,2),(8,3),(12,4),(16,5),(20,6)] if n<=cap)
        else:bonus=None
        for f in row['features']+row['holds']:
            t=span(f['evidence'],unit)
            require(f['evidence']['start']>=prior['evidence']['start'] and
                    f['evidence']['end']<=prior['evidence']['end'])
            require(f['lines'] and all(len(v)==2 and
                    all(q['box'][0]<q['box'][2] and q['box'][1]<q['box'][3] and len(q['pixels'])==64 for q in v)
                    for v in f['lines']))
            if 'reason' in f:
                require(f in row['holds'])
                continue
            kind=f['kind']
            if kind in ('save','skill'):
                require(bonus)
                raw=re.split(r'\s+(?=[+-])',t)
                require(len(raw)==2)
                amount=int(raw[1].replace(' ',''))
                k=f['ability']
                if kind=='skill':
                    require(raw[0]==f['name'] and raw[0] in SKILLS[k])
                else:require(raw[0].lower()==k==f['name'])
                pb=amount+5-known[k]//2
                require(pb in [bonus,2*bonus] and pb==bonus*f['multiple'] and amount==f['total'])
                totals['trained']+=1
                if pb==2*bonus:totals['twice']+=1
            if kind=='threshold':
                require(bonus and t.split()[2].lower()[:3]==f['ability'])
                require(int(t.split()[-1])==f['dc']==known[f['ability']]//2+3+bonus)
            if kind=='slot':
                level,amount=map(int,re.findall('[0-9]+',t))
                require(level==f['level'] and amount==f['count'] and t.endswith('slot)' if amount==1 else 'slots)'))
                totals['available']+=amount
            if kind=='ward':
                require(sorted(t[len('Condition Immunities '):-len(' Senses')].split(', '))==f['conditions'])
                totals['wards']+=len(f['conditions'])
            if kind in ('sense','speed'):
                require(int(re.findall('[0-9]+',t)[0])==f['feet'])
                require(f.get('sense',f.get('mode')) in t.split())
            if kind=='keen':
                require(all(phrase in t.split('rely on ')[-1] for phrase in f['senses']))
            if kind=='still':require('remains motionless' in t and 'indistinguishable' in t)
    require(not previous and totals['available']==76 and totals['trained']==55 and totals['wards']==38)
    return totals

def inventory(data,src,units,layout):
    counts=Counter()
    pages={}
    for area,block in data['groups'].items():
        for page in block:
            k=page['unit']
            require(k not in pages and area==units[k]['section'] and units[k]['pin']==page['pin'])
            pages[k]=page
    require(set(pages)==set(units))
    records={r.seal(row):row for row in g.table(g.SOURCE/'references.tsv')}
    selected={k for k,v in records.items() if v['kind'] in ('npc','encounter','faction')}
    for q in data['inventory']:
        row=records[q['record']]
        selected.remove(q['record'])
        require(row['kind']==q['kind'] and row['units'].split()==[a['unit'] for a in q['pages']])
        for page in q['pages']:
            require(q['id'] in pages[page['unit']]['references'])
        for side,peers in q['peers'].items():
            require(row[side].split()==[records[p['record']]['id'] for p in peers])
    require(not selected)
    words=M.o.readings(units,layout)
    seen=set()
    prior=src['roster']
    registered={kind:{(z['unit'],z['start'],z['end']) for z in prior[field]}
                for kind,field in [('profile','appearances'),('reference','references')]}
    registered['prior']={(z['unit'],z['start'],z['end']) for t in prior['unassigned'] for z in t['occurrences']}
    # Count generic words independently with a token scan, including plurals.
    registered['role']={(k,i.start(),i.end()) for k,u in units.items()
                        for i in re.finditer(r'(?<![A-Za-z0-9_-])[A-Za-z]+(?![A-Za-z0-9_-])',u['text'])
                        if i[0].lower() in M.FORMS}
    for k,row in pages.items():
        for site in row['sites']:
            require(site['id'] not in seen)
            seen.add(site['id'])
            e=site['evidence']
            text=span(e,units[k])
            for hit in site['signals']:
                kind=hit['kind']
                if kind in registered:registered[kind].remove((k,e['start'],e['end']))
                else:require(kind=='subject')
            visual=site['visual']
            if visual['status']=='supported':
                chosen=[words[k]['layers'][0]['words'][i] for i in visual['words']]
                require(chosen and all(w[4]>=60 for w in chosen))
                literal=''.join(z.lower() for w in chosen for z in w[5] if z.isalnum())
                require(literal==''.join(z.lower() for z in text if z.isalnum()))
                counts['matchedOptical']+=1
            if site['lexical']:
                require(visual['status']=='supported')
                signal,=[s['binding'] for s in site['signals'] if s['kind']=='profile']
                parent=prior['appearances'][int(signal['mention'][1:])]
                require(parent['pattern'] in ('title','plural') and parent['candidates']==[site['lexical']])
                require(parent['unit']==k and parent['start']==e['start'] and parent['end']==e['end'])
                counts['lexicalOnly']+=1
    require(all(not x for x in registered.values()))
    require(len(data['intro'])==sum(len(p[f]) for p in src['intro']['places'] for f in ('people','roles','encounters')))
    for z in data['intro']:span(z['proof'],units[z['unit']])
    return counts

def private_replay(expanded=False):
    js=str(Path(__file__).with_name('actor-trials.cjs'))
    options=['--expanded'] if expanded else []
    # No raw checkpoint on standard output, in a file, or on a command line.
    # Redirect errors internally. Only aggregate results may leave the test.
    read,write=os.pipe()
    try:
        with Popen(['node',js,'--produce',str(write),*options],stdout=PIPE,stderr=PIPE,
                   pass_fds=(write,)) as producer:
            os.close(write);write=None
            with os.fdopen(read,'rb') as stream:
                read=None
                receiver=run(['node',js,'--verify',*options],stdin=stream,capture_output=True,timeout=90)
            result,err=producer.communicate(timeout=30)
            require(not producer.returncode and not result and not err and not receiver.returncode and not receiver.stderr)
            values=json.loads(receiver.stdout)
            require(all(type(v) is int and 0<=v<100000 for v in values.values()))
            require(values['freshContinuations']==51 and values['abilityTrials']==216 and values['slotDebits']==76)
            return values
    finally:
        if write is not None:os.close(write)
        if read is not None:os.close(read)

def supplement(refresh=False):
    data=load(F.PARENT)
    lines=load(O.RECORD)
    require(lines['parent']==PINS[F.PARENT] and lines['reading']==data['readings'])
    if refresh:require(lines==O.build())
    units,layout,_=F.L.inputs()
    frames=M.o.readings(units,layout)
    originals={q['id']:q for q in A.trusted('roster-v2',F.ROSTER)['profiles']}
    blobs={q['owner']:q for q in data['profiles']}
    bands={q['owner']:f['band'] for q in blobs.values() for f in q['features'] if f['kind']=='rating'}
    need={(q['owner'],h['kind']) for q in blobs.values() for h in q['holds'] if h['kind']!='still'}
    need.update((k,'rating') for k in blobs.keys()-bands.keys())
    summary=O.summary(lines)
    for row in lines['records']:
        key,k,kind=row['owner'],row['unit'],row['kind']
        need.remove((key,kind))
        p=blobs[key]
        old=originals[key]
        require(units[k]['pin']==row['source'] and k==p['unit'] and r.seal(old)==row['profile'])
        words=frames[k]['layers'][0]['words']
        source=[]
        for line in row['lines']:
            seq=[words[i] for i in line['indices']]
            require(seq==sorted(seq,key=lambda v:v[0]) and 80<=line['confidence']<=min(v[4] for v in seq))
            source.extend(w[5] for w in seq)
        literal=' '.join(source)
        require(sha256(literal.encode()).hexdigest()==row['literal'])
        additions=row['additions']
        if kind=='rating':
            n=1 if '/' in source[1] else int(source[1])
            require(additions==[dict(kind='rating',band=n)] and key not in bands)
            bands[key]=n
        elif kind=='save':
            scores={s['ability']:s['value'] for s in p['scores']}
            bonus=next(pb for cap,pb in [(4,2),(8,3),(12,4),(16,5),(20,6)] if bands[key]<=cap)
            expected=[]
            for label,num in zip(source[2::2],source[3::2],strict=True):
                name=label.lower()
                total=scores[name]//2-5+bonus
                require(int(num.rstrip(','))==total)
                expected.append(dict(kind='save',ability=name,name=name,total=total,multiple=1))
            require(expected==additions)
        elif kind=='ward':
            require(additions==[dict(kind='ward',conditions=sorted(t.rstrip(',') for t in source[2:]))])
        elif kind=='sense':
            expected=[]
            if old['passive']:require(old['passive']['value']==int(source[-1]))
            else:expected.append(dict(kind='passive',value=int(source[-1])))
            if len(source)>4:
                require(source[4:8]==['(blind','beyond','this','radius),'])
                expected.append(dict(kind='sense',sense=source[1],feet=int(source[2]),limit='blind-beyond'))
            require(expected==additions)
        else:raise ValueError('Unknown category')
    require(not need and len(bands)==18)
    summary['refusals']=0
    for k,bad in [('permissions',['play']),('parent',''),('records',[]),('reading','')]:
        summary['refusals']+=expect_bad(lambda:check_doc(g.encode({**lines,k:bad}),O.RECORD))
    for k in ('owner','profile','literal','unit','lines','header','additions','source'):
        bad=deepcopy(lines)
        bad['records'][0][k]=None
        summary['refusals']+=expect_bad(lambda:check_doc(g.encode(bad),O.RECORD))
    replay=private_replay(True)
    require(replay['saveTrials']==28 and replay['immunities']==49 and replay['rangeTrials']==30
            and replay['perceptionTrials']==40 and replay['productionChanges']==0)
    return {'actor-lines':summary,'actor-expanded':replay}

def run_all(refresh=False):
    src=r.sources()
    units,layout,path=F.L.inputs()
    data=load(F.PARENT)
    manifest=load(M.REPORT)
    if refresh:
        require(F.build()==data)
        require(M.compile_manifest()==manifest)
    totals=features(data,src,units)
    totals.update(inventory(manifest,src,units,layout))
    for name,record in [(F.PARENT,data),(M.REPORT,manifest)]:
        for k,bad in [('permissions',['play']),('authority','active'),('format',2)]:
            totals['denials']+=expect_bad(lambda:check_doc(g.encode({**record,k:bad}),name))
    for branch,value in [('unit','wrong'),('owner','untyped'),('features',[{}]),('holds',[{}]),('scores',[])]:
        item=deepcopy(data);item['profiles'][0][branch]=value
        totals['denials']+=expect_bad(lambda:check_doc(g.encode(item),F.PARENT))
    for text,name,want in [('River speaks softly.','River','direct-speech'),
            ('If noticed, River speaks softly.','River','conditional-speech'),
            ('River waits.','River','direct-action'),('River’s reply','River','possessive'),
            ('two guards','guards','quantity'),('River Street','River','other')]:
        left=text.index(name)
        require(M.semantics(text,left,left+len(name),[])==want)
    return {'actor-fields':F.summary(data),'actor-sites':M.summary(manifest),
            'actor-audit':dict(totals),'actor-trials':private_replay()}

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--recompute',action='store_true')
    parser.add_argument('--expanded',action='store_true')
    parser.add_argument('--evidence',action='store_true')
    args=parser.parse_args()
    try:
        require(not args.evidence or args.recompute)
        output=supplement(args.recompute) if args.expanded else run_all(args.recompute)
        for name,record in output.items():
            text=json.dumps(record,indent=2,sort_keys=True)+'\n'
            if args.evidence:
                file=ROOT/'evidence'/'production'/'21'/(name+'.log')
                if file.exists():require(file.read_text()==text)
                else:file.write_text(text)
            print(name,text)
    except Exception as e:
        location=[(frame.name,frame.lineno) for frame in traceback.extract_tb(e.__traceback__)]
        raise SystemExit('Actor review failed: '+type(e).__name__+' '+str(location)) from None
