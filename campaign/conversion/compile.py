"""Offline review boundary. No general import, campaign writer or release output."""
from hashlib import sha256
import json
import os
from pathlib import Path
import re
from tempfile import NamedTemporaryFile

ROOT = Path(__file__).resolve().parents[2]
PRIVATE = ROOT/'private/campaigns/conversion'
STAGE = PRIVATE.parent/'stage8'
SOURCE = PRIVATE.parent/'curse-of-strahd'
BASE = 'a8688b9de686e4f4edb3749fc5d64f0af1bf4926201399fdfc16334b708254ba'
ABILITIES = dict(str='Strength', dex='Dexterity', con='Constitution', int='Intelligence',
                 wis='Wisdom', cha='Charisma')
ID = re.compile(r'[a-z][a-z0-9-]{0,48}')


def require(value):
    if not value:
        raise ValueError('Review verification failed')


def unique(items):
    data = dict(items)
    require(len(items) == len(data))
    return data


def read(path):
    return json.loads(path.read_bytes(), object_pairs_hook=unique)


def encoded(value):
    return (json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False)+'\n').encode()


def digest(path):
    h = sha256()
    with path.open('rb') as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


def ensure_private(path, directory=False):
    require(not path.is_symlink() and (path.is_dir() if directory else path.is_file()))
    info = path.stat()
    require(info.st_uid==os.getuid() and info.st_mode & 0o077 == 0)


def atomic(name, data):
    """Publish only inside the isolated workspace after every check has passed."""
    require(name in ('checks.json','trials.json'))
    ensure_private(PRIVATE, True)
    final = PRIVATE/name
    if final.exists() or final.is_symlink():
        ensure_private(final)
    with NamedTemporaryFile(dir=PRIVATE,delete=False) as temp:
        try:
            temp.write(data)
            temp.flush()
            os.fsync(temp.fileno())
            os.replace(temp.name,final)
        finally:
            Path(temp.name).unlink(missing_ok=True)


def intake():
    from pypdf import PdfReader
    ensure_private(PRIVATE,True)
    ensure_private(PRIVATE/'inspection',True)
    for file in ['review.json','review.sha256']:
        ensure_private(PRIVATE/file)
    qpath=STAGE/'queue/review-queue.json'
    require(digest(qpath)==BASE)
    queue=read(qpath)
    pins={'stock':STAGE/'register.json','index':STAGE/'index.json',
          'reading':SOURCE/'reading/pages.tsv','supplement':STAGE/'extended/comparison.json',
          'method':STAGE/'queue/mine.py'}
    require(all(digest(path)==queue[field] for field,path in pins.items()))
    units=read(pins['stock'])['units']
    supplement=read(pins['supplement'])
    baseline=read(pins['index'])
    eligible={key for key,item in units.items()
              if item['review']=='unprocessed' and item['pdf'] not in supplement['newlyScoped']}
    require(eligible==set(queue['pages']) and len(eligible)==190)
    missing=set()
    for key, item in queue['pages'].items():
        n=item['pdf']
        require(item['active'] is False and item['approved'] is False and item['authority']=='review-only')
        require(n==units[key]['pdf'] and item['unit']==key)
        require(item['pageText']==units[key]['pageText']==baseline[n-1]['fingerprint'])
        missing.update(k for k in item['requirements'] if queue['rules'][k]=='missing')
    require(len(missing)==19)
    meta=read(SOURCE/'manifest.json')['sources'][0]
    book=Path(meta['locator'])
    require(digest(book)==meta['fingerprint']==queue['source'])
    doc=PdfReader(book)
    require(len(doc.pages)==len(baseline))
    ledger=review()
    texts={}
    for row in ledger['rows']:
        n=row['pdf']
        page=doc.pages[n-1].extract_text().replace('\xad\n','').replace('\xad','')
        texts[n]=page
    return ledger,queue,texts


def review():
    path=PRIVATE/'review.json'
    pin=(PRIVATE/'review.sha256').read_text().strip()
    raw=path.read_bytes()
    require(sha256(raw).hexdigest()==pin)
    return json.loads(raw,object_pairs_hook=unique)


def check_cue(spec):
    kind=spec['kind']
    require(kind in {'ability','skill','passive','save'})
    require(set(spec)==({'ability','kind','dc','skill'} if kind in ('skill','passive') else {'ability','kind','dc'}))
    require(type(spec['dc']) is int and 1<=spec['dc']<=30)
    ability=ABILITIES[spec['ability']]
    if 'skill' in spec:
        require(re.fullmatch(r'[A-Za-z ]{1,24}',spec['skill']))
        ability+=' ('+spec['skill']+')'
    if kind=='passive':
        return f"passive {ability} score of {spec['dc']} or higher"
    ending='saving throw' if kind=='save' else 'check'
    return f"DC {spec['dc']} {ability} {ending}"


def compile_reviews(ledger,queue,texts):
    require(set(ledger)=={'version','queue','rows'} and type(ledger['version']) is int and ledger['version']==1)
    require(ledger['queue']==BASE and 4<=len(ledger['rows'])<=32)
    out=[]
    ids,visited,triggers,kinds=set(),set(),set(),set()
    for row in ledger['rows']:
        require(set(row)=={'pdf','printed','id','trigger','authority','offset','pageHash','stripHash','check','tests','limit'})
        key,trigger,n=row['id'],row['trigger'],row['pdf']
        require(type(n) is int and type(row['printed']) is int and n-1==row['printed'])
        require(ID.fullmatch(key) and ID.fullmatch(trigger) and key not in ids and trigger not in triggers)
        require(n not in visited and row['authority']=='isolated-check-only' and len(row['limit'])>=32)
        unit=queue['pages'][f'u.pdf{n:03}']
        require(unit['pdf']==n and unit['active'] is False and unit['approved'] is False and unit['authority']=='review-only')
        require(sha256(texts[n].encode()).hexdigest()==unit['pageText']==row['pageHash'])
        strip=PRIVATE/'inspection'/f'p{n:03}.png'
        ensure_private(strip)
        require(digest(strip)==row['stripHash'])
        check=row['check']
        cue=check_cue(check)
        # The lexical scan distinguishes previously supported skills from
        # additional skills. An ability mention alone never verifies a skill.
        if check['kind']=='skill':
            bounded={'Perception','Insight','Persuasion','Deception','Stealth','Investigation','Survival'}
            family='check.bounded' if check['skill'] in bounded else 'check.other'
            require('check.ability' in unit['requirements'])
        else:
            family={'ability':'check.ability','passive':'check.passive','save':'check.save'}[check['kind']]
        require(family in unit['requirements'])
        start=row['offset']
        normalized=' '.join(texts[n].split())
        require(type(start) is int and start>=0 and normalized.startswith(cue,start))
        require(not normalized[start+len(cue):start+len(cue)+1].isalnum())
        require(len(row['tests'])==2)
        for test,expect in zip(row['tests'],(True,False)):
            require(set(test)=={'sheet','success','total','faces','syntheticDisadvantage'})
            require(test['sheet'] in ('fighter','wizard','scholar-fighter','scholar-wizard'))
            require(test['success'] is expect and type(test['total']) is int and (test['total']>=check['dc'])==expect)
            passive=check['kind']=='passive'
            require(test['syntheticDisadvantage'] is (passive and not expect))
            require(type(test['faces']) is list and len(test['faces'])==(0 if passive else 1))
            require(all(type(d) is int and 1<=d<=20 for d in test['faces']))
        out.append({'id':key,'requires':trigger,'check':dict(check)})
        visited.add(n)
        ids.add(key)
        triggers.add(trigger)
        kinds.add(check['kind'])
    require(len(kinds)>=3)
    # Reject semantically valid edits, e.g. equal-DC cue substitutions, until a
    # new independent review is explicitly pinned in the private workspace.
    require(encoded(ledger)==encoded(review()))
    return {'format':'andnd.private.checks.1','revision':sha256(encoded(ledger)).hexdigest(),
            'scope':'disposable-mechanics-only','checks':sorted(out,key=lambda c:c['id'])}


def build():
    inputs=intake()
    batch=compile_reviews(*inputs)
    atomic('checks.json',encoded(batch))
    return batch


if __name__=='__main__':
    try:
        result=build()
        print('PASS 190 source units and 19 missing families reconciled. Review-only status preserved.')
        print('PASS',len(result['checks']),'verified decisions compiled for isolated tests. No areas approved.')
    except Exception:
        raise SystemExit('FAIL private review or inputs changed. No game data written.') from None
