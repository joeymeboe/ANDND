"""Build private, deterministic definitions for the disposable regional rehearsals.

No narrative text is exported. Candidate references and timers carry evidence
for a reviewer. They grant neither passage, an occurrence, nor disclosure.
"""
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile
import json
import os
import re
import stat

ROOT = Path(__file__).resolve().parents[2]
PRIVATE = ROOT/'private'/'campaigns'
BASE = PRIVATE/'production-source'
NAMES = ('regions','layout','citations','profiles','roster','roster-review','rules','locators')
BASIS = '8b9ab993fd12b0e98a92434c9f83a783061a91fc94f73c9ea0a78a8b33f5ea87'
PINS = {
    'production-source/atlas': '2be6146d6e49b88d3716c9034bb6bd3f4fe2e8456a53b06fad27fa84f334868b',
    'production-source/intro': 'cc970d6a390f63f42f2b57f3b9b2d88df22a30f65011c7c126931c80877a2d5b',
    'conversion/links': '87e49bdbb264a8be6cd1f8d28c7b378ba0313d0b626fafe665f0bc3e6e3920ff',
    'conversion/variants/review': '0c187a1109dbe2ac41ae21bf8234db3a0d33b0090d7e2c3d261584eb814328f9',
}
def require(test):
    if not test:
        raise ValueError('Preparation mismatch')

def encode(v):
    return (json.dumps(v, ensure_ascii=False, sort_keys=True, separators=(',',':'))+'\n').encode()

def seal(v):
    return sha256(encode(v)).hexdigest()

def private(path, directory=False):
    s=path.lstat()
    require(s.st_uid==os.getuid() and not s.st_mode & 0o077)
    require(stat.S_ISDIR(s.st_mode) if directory else stat.S_ISREG(s.st_mode) and s.st_nlink==1)

def sources():
    for d in (ROOT/'private',PRIVATE,BASE,PRIVATE/'conversion',PRIVATE/'conversion'/'variants'):
        private(d,True)
    def load(path):
        private(path)
        return path.read_bytes()
    blocks={name:load(BASE/(name+'.json')) for name in NAMES}
    require(sha256(b'andnd.roster.preparation.2'+b''.join(sha256(b).digest() for b in blocks.values())).hexdigest()==BASIS)
    for name,pin in PINS.items():
        block=load(PRIVATE/(name+'.json'))
        require(sha256(block).hexdigest()==pin)
        blocks[name.split('/')[-1]]=block
    return {k:json.loads(b) for k,b in blocks.items()}

def context(src):
    units={k:r for k,r in src['citations']['units'].items() if r['status']=='review-only' and r['approval']=='withheld'}
    atlas=src['atlas']
    require(atlas['authority']=='authoring-only' and atlas['revision']==src['citations']['revision']==src['layout']['revision'])
    regions=src['regions']['regions']
    owners={}
    for region in regions:
        require(region['authority']=='review-only')
        for k in region['units']:
            require((k in units)==(k not in region['blocked']))
            if k in units:
                require(k not in owners)
                owners[k]=region['id']
    layout={d['unit']:d for d in src['layout']['units']}
    require(len(owners)==237 and set(owners)==set(units)==set(layout))
    for k,v in units.items():
        require(layout[k]['group']==owners[k] and layout[k]['source']==v['pin'])
    return units,owners,layout

def proof(u,start,end):
    require(0<=start<end<=len(u['text']))
    return dict(pin=u['pin'],start=start,end=end,digest=sha256(u['text'][start:end].encode()).hexdigest())

def disputed(row,left,right):
    return any(a<right and (left<b or left==a==b) for a,b in (d['source'] for d in row['disagreements']))

ABILITIES=('str','dex','con','int','wis','cha')
SCORE=re.compile(r'\b(STR|DEX|CON|INT|WIS|CHA) (\S{1,3}) \( *([+-])(\S)([)} ]*)')

def profiles(src,units,owners,layout):
    original=src['profiles']['profiles']
    meta={r['id']:r for r in src['roster-review']['entries']}
    definitions={}
    tests={t['id']:t for t in src['atlas']['rules']}
    for entry in original:
        ident=entry['id']
        author=meta[ident]
        k=author['unit']
        v=units[k]
        source=entry['source']
        start=source['offset']
        require(ident not in definitions and source['hash']==v['pin']==author['source'] and source['pdf']==v['pdf'])
        require(v['text'].startswith(source['cue'],start) and entry['scope']=='isolated-trait-only')
        stop=min([q['source']['offset'] for q in original if q['source']['pdf']==v['pdf'] and q['source']['offset']>start]+[len(v['text'])])
        body=v['text'][start:stop]
        require(body.count('Armor Class')==1 and not disputed(layout[k],start,stop))
        matches=list(SCORE.finditer(body,len(source['cue']),len(source['cue'])+380))
        require([m[1].lower() for m in matches]==list(ABILITIES))
        values=[]
        for m in matches:
            # Never use a modifier to reconstruct a damaged score or silently
            # convert OCR letters to digits. Derive arithmetic from clear scores.
            clear=re.fullmatch('[1-9][0-9]?',m[2]) is not None
            value=int(m[2]) if clear else None
            bonus=(value-10)//2 if clear else None
            printed=m[4] in '0123456789' and clear
            require(not clear or 1<=value<=30)
            require(not printed or int(m[3]+m[4])==bonus)
            values.append(dict(ability=m[1].lower(),score=value,modifier=bonus,printed=printed,
                               evidence=proof(v,start+m.start(),start+m.end())))
        def exact(pattern):
            hits=list(re.finditer(pattern,body,re.I))
            if len(hits)!=1:
                return None
            atom=hits[0]
            return dict(value=int(atom[1]),evidence=proof(v,start+atom.start(),start+atom.end()))
        passive=exact(r'\bpassive Perception ([0-9]{1,2})\b')
        resistance=exact(r'\bLegendary Resistance\s*\((\d)/Day\)\.\s*If [^.]{1,80} fails a saving throw, [^.]{1,80} can choose to succeed instead\.')
        if entry['binding']:
            q=tests[entry['binding']]
            e=entry['effect']
            require(q['unit']==k and q['scope']=='audience' and q['checks']==[e['check']] and q['requires']==e['all'])
            require(q['passBranch']==e['onPass'] and q['failBranch']==e['onFail'] and q['options']['trigger']==e['trigger'])
        definitions[ident]=dict(id=ident,unit=k,region=owners[k],category=author['classOf'],kind=entry['kind'],
                                ac=entry['ac'],hp=entry['hp'],speed=entry['speed'],trait=entry['binding'],
                                scores=values,passive=passive,resistance=resistance,evidence=proof(v,start,stop))
    require(len(definitions)==len(meta)==18)
    links=[]
    for i,item in enumerate(src['roster']['appearances']):
        k=item['unit']
        require(item['authority']=='review-only' and item['owner']==owners[k] and item['source']==units[k]['pin'])
        left,right=item['start'],item['end']
        require(len(item['candidates'])==1)
        candidate=item['candidates'][0]
        require(candidate in definitions)
        good=item['pattern'] in ('title','plural') and item['second']
        if good:
            words=[meta[candidate]['title'],*meta[candidate]['plural']]
            require(units[k]['text'][left:right].casefold() in [w.casefold() for w in words])
        links.append(dict(id=f'm{i:04d}',region=owners[k],unit=k,identity=candidate if good else None,
                          reference=seal(item),state='lexical' if good else 'withheld'))
    return dict(format=2,authority='rehearsal-only',basis=BASIS,profiles=list(definitions.values()),mentions=links)

def decisions(src,units,owners):
    """Carry only explicit training grants and reviewed branch scopes."""
    cases={'intro-'+r['id']:r for r in src['intro']['cases'] if r['check']}
    policies={r['id']:policy for r,policy in zip(src['review']['rows'],('trained','fixed','equipment'),strict=True)}
    approved=src['links']
    require(len(approved['trained'])==1)
    trained=set(approved['trained'])
    trained.update(k for k,r in cases.items() if r['kind']=='tool')
    trained.update(k for k,v in policies.items() if v=='trained')
    trained.update(r['id'] for r in src['rules']['entries'] if r['kind']=='tool')
    tests={}
    for q in src['atlas']['rules']:
        k=q['unit']
        key=q['id']
        require(q['state']=='bounded' and key not in tests and k in units)
        hit=[r for r in units[k]['checks'] if r['reviewed']==key and r['offset']==q['offset']]
        require(len(hit)==1 and units[k]['text'][q['offset']:q['end']]==hit[0]['cue'])
        require((key in cases)==(q['scope']=='discovery'))
        require((key in policies)==bool(q['options'].get('modifier')))
        require(key not in trained or all(t['kind']=='ability' for t in q['checks']))
        if key in approved['observations']:
            require(q['scope']=='audience' and q['passBranch']['audience']=='actor' and q['failBranch'] is None
                    and q['checks'][0]['kind']!='save')
        tests[key]={**q,'region':owners[k],'trained':key in trained,'reportable':key in approved['observations'],
                    'policy':policies.get(key),'evidence':proof(units[k],q['offset'],q['end'])}
    require(len(tests)==164 and len(trained)==9 and trained<=set(tests))
    require(len(set(approved['observations']))==3 and set(approved['observations'])<=set(tests))
    require(all(a in tests and b in tests and a!=b for a,b in approved['pairs']))
    return list(tests.values())

LITERAL=re.compile(r'\b(after|every|for|within|in) ([1-9][0-9]{0,3}) (hour|minute|week|round|day)(s?)\b',re.I)
MINUTES={'hour':60,'minute':1,'day':1440,'week':10080}
def obligations(src,units,owners,layout):
    timers=[]
    spots=[]
    for k,u in units.items():
        for m in LITERAL.finditer(u['text']):
            prefix,amount,unit,plural=m[1].lower(),int(m[2]),m[3].lower(),m[4]
            if bool(plural)!=(amount!=1) or disputed(layout[k],m.start(),m.end()):
                continue
            # Round counters and time on a calendar cannot be interchanged.
            ticks=amount*MINUTES.get(unit,1)
            clock='round' if unit=='round' else 'minute'
            timers.append(dict(id=f't{len(timers):03d}',unit=k,region=owners[k],clock=clock,
                               ticks=ticks,kind=prefix,evidence=proof(u,m.start(),m.end())))
    for page in src['locators']['pages']:
        k=page['unit']
        for m in page['spots']:
            if m['kind'] not in ('delayed','outcome'):
                continue
            require(m['status']=='located' and m['offset'] in units[k]['markers'][m['kind']])
            literal=[t['id'] for t in timers if k==t['unit'] and m['offset']==t['evidence']['start']]
            require(len(literal)<=1)
            direction=None
            if m['kind']=='outcome':
                match=re.match(r'on a (failed|failure|successful|success)\b',units[k]['text'][m['offset']:],re.I)
                require(match)
                direction='pass' if match[1].lower().startswith('s') else 'fail'
            spots.append(dict(id=f'b{len(spots):03d}',unit=k,region=owners[k],kind=m['kind'],
                              evidence=proof(units[k],m['offset'],m['end']),literal=next(iter(literal),None),
                              direction=direction,authority='unassigned'))
    return timers,spots

def assemble(src):
    units,owners,layout=context(src)
    cast=profiles(src,units,owners,layout)
    tests=decisions(src,units,owners)
    timers,markers=obligations(src,units,owners,layout)
    batches=[]
    links=[]
    for region in src['regions']['regions']:
        name=region['id']
        batch=dict(id=name,units=[k for k in region['units'] if k in units],
                   decisions=[q['id'] for q in tests if q['region']==name and q['scope']!='group-member'],
                   timers=[t['id'] for t in timers if t['region']==name],
                   markers=[m['id'] for m in markers if m['region']==name],
                   mentions=[m['id'] for m in cast['mentions'] if m['region']==name and m['identity']])
        batches.append(batch)
        for ref in region['references']:
            i=len(links)
            link=src['atlas']['edges'][i]
            require(link['id']==f'r{i:04d}' and link['unit']==ref['unit'] and link['offset']==ref['offset']
                    and name==owners[ref['unit']] and link['type']==ref['type'])
            dest=link['destination']
            if link['state']=='linked':
                require(dest in units and dest==ref['destination'] and link['target'] and
                        src['atlas']['targets'][link['target']]['unit']==dest)
            else:
                require(link['state']=='withheld' and not dest and not link['target'])
            links.append(dict(id=link['id'],region=name,unit=link['unit'],to=owners.get(dest),
                              destination=dest,proof=seal(link),authority='reference-only'))
    require(len(links)==len(src['atlas']['edges']))
    core=dict(format=2,authority='rehearsal-only',basis=BASIS,pins=PINS,cast=seal(cast),
              groups=batches,tests=tests,links=links,timers=timers,obligations=markers,
              pairs=src['links']['pairs'])
    return {'roster-v2':cast,'regions-v2':core}

def store(name,value):
    require(name in ('roster-v2','regions-v2'))
    payload=encode(value)
    target=BASE/(name+'.json')
    private(BASE,True)
    if not target.exists():
        with NamedTemporaryFile(dir=BASE,prefix=name+'-',delete=False) as file:
            try:
                file.write(payload)
                file.flush()
                os.fsync(file.fileno())
                os.link(file.name,target)
            finally:
                Path(file.name).unlink(missing_ok=True)
    private(target)
    require(target.read_bytes()==payload)

if __name__=='__main__':
    try:
        for name,value in assemble(sources()).items():
            store(name,value)
    except Exception:
        raise SystemExit('Private rehearsal inputs changed or incomplete.')
    print('Private rehearsal definitions verified.')
