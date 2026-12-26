"""Cross-check Android observations with approved static package and browser evidence.

Read-only. Does not open a database, execute game code or approve a result.
"""
import hashlib
import json
from decimal import Decimal
from pathlib import Path
import re
import sys
from zipfile import ZipFile

BASE = Path(__file__).resolve().parents[3]
PROOF = BASE/'evidence/production/universal-effects/dev74'
WORK = BASE/'private/universal-effects-dev74'


def require(ok, why):
    if not ok:
        raise ValueError(why)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def encoded(value, ordered=True):
    def wire(x):
        if isinstance(x, list):
            return '['+','.join(map(wire,x))+']'
        if isinstance(x, dict):
            keys = sorted(x,key=lambda k:k.encode('utf-16-be')) if ordered else list(x)
            def index(k):
                return int(k) if re.fullmatch('0|[1-9][0-9]{0,9}',k) and int(k)<4294967295 else 4294967295
            return '{'+','.join(wire(k)+':'+wire(x[k]) for k in sorted(keys,key=index))+'}'
        if isinstance(x, float):
            if x == 0:
                return '0'
            # JS writes terrain heights such as 4e-6 in decimal notation.
            if 1e-6 <= abs(x) < 1e21:
                return format(Decimal(repr(x)), 'f').removesuffix('.0')
            return json.dumps(x,allow_nan=False).replace('e-0','e-')
        if type(x) is int:
            require(abs(x)<2**53,'unexpected numeric precision')
        return json.dumps(x,ensure_ascii=False,allow_nan=False)
    return wire(value).encode()


def edition(assets, output):
    # Read the passive data range only. Never evaluate the worker or its scripts.
    label = 'definition and reviewed record schema'
    (_, offset, size, pin), = [r for r in output['ranges'] if r[0] == label]
    raw = assets['effects.js'][offset:offset+size]
    prefix = b'const Terms74='
    require(sha(raw) == pin and raw.startswith(prefix) and raw.endswith(b';\n'), 'unknown terms range')
    terms = json.loads(raw[len(prefix):-2])
    power = terms['definition']
    units = [dict(id=k, dimension=d, perWhole=1) for k,d in (
        (power['unit'], 'body.health'), ('roll.point','roll.score'),
        (power['priceUnit'],'mind.effort'), ('space.foot','space.distance'))]
    # The probe records the precise wire order used by this generation.
    return dict(rules=sha(encoded(terms['policies'])),
                vocabulary=sha(encoded(dict(vocabulary=units, contract=terms['contract']))),
                definitions=sha(encoded(terms['registry'])), contentGeneration=terms['content'],
                journalGeneration=terms['generation'], map=sha(encoded(json.loads(assets['map.json']))))


def compare(tag):
    require(re.fullmatch(r'(cold|journeyandroid|walkpay)[0-9]+', tag), 'unexpected run')
    pins = {}
    def read(name):
        path = PROOF/name
        require(path.resolve(strict=True) == path, 'linked evidence')
        data = path.read_bytes()
        pins[name] = sha(data)
        return json.loads(data)
    plan, review, result = [read(tag+'/'+name+'.json') for name in ('proposal','review','result')]
    require(review['accepted'] is True and review['reviewer']=='chat4' and review['author']=='chat1'
            and not review['gaps'] and result['proposal']==review['proposal']==pins[tag+'/proposal.json']
            and result['review']==pins[tag+'/review.json'] and result['passed'] is True, 'unverified run')
    native = plan['native']
    require(re.fullmatch(r'native[0-9]+', native) and result['native']==native, 'unexpected build')
    accepted = read(native+'/acceptance.json')
    require(accepted['reviewer']=='chat4' and accepted['accepted'] is True and not accepted['gaps']
            and plan['inputs'][str(PROOF.relative_to(BASE)/native/'acceptance.json')]==pins[native+'/acceptance.json'],
            'unverified package')
    phone = read(native+'/proposal.json')['phone']
    require(re.fullmatch(r'phone[0-9]+', phone), 'unexpected browser')
    files = read(phone+'/proposal.json')['outputs']
    browser = read(phone+'/result.json')['observed']
    for key in (native+'/proposal.json', phone+'/proposal.json', phone+'/result.json'):
        require(accepted['pins'][key]==pins[key], 'parent changed')
    observed = result['observed']
    pair = observed['pair']
    require(observed['passed'] and observed['loopbackOnly'] and not observed['usbVisible'] and
            observed['fresh'] and observed['transportVerified'] and observed['airplaneMode'], 'isolation')
    require(pair['parent']==accepted['pins']['ANDND-effects-dev74.apk'], 'wrong test parent')
    require({k for k in accepted['pins'] if k.startswith('assets/')}==
            {k for k in pair['sameEntries'] if k.startswith('assets/')}, 'asset set')
    original = WORK/native/'ANDND-effects-dev74.apk'
    require(sha(original.read_bytes())==pair['parent'], 'package changed')
    with ZipFile(original) as archive:
        names = [k for k in archive.namelist() if not k.startswith('META-INF/')]
        require(len(names)==len(set(names)) and
                {k:sha(archive.read(k)) for k in names}==pair['sameEntries'], 'installed content differs')
        for key, value in pair['sameEntries'].items():
            if key=='resources.arsc' and key not in accepted['pins']:
                continue  # Earlier decisions pin the resource table through the full package.
            require(accepted['pins'][key]==value, 'original approval differs')
    assets = {}
    for key in ('effects.js','map.json'):
        data = (WORK/phone/key).read_bytes()
        require(sha(data)==files[key]['sha256']==pair['sameEntries']['assets/'+key], 'passive input changed')
        assets[key] = data
    version = edition(assets, files['effects.js'])
    digest = sha(encoded(version, False))
    require(browser['observations'] and all(x['version']==version for x in browser['observations']), 'browser edition')
    require(len(browser['summary'])==4 and all(x['retry'] and x['matched'] for x in browser['summary']), 'retry')
    phases = {'cold':'pending blocked paid reopen', 'journey':'pending blocked paid reopen battle home ack drain final',
              'walkpay':'walking halt unpaid blocked paid lost resend expire rested'}[plan['profile']].split()
    trips = observed['journeys']
    require(len(trips)=={'cold':1,'journey':4,'walkpay':2}[plan['profile']], 'trip count')
    frames = {}
    measured = editions = 0
    for trip in trips:
        require([s['phase'] for s in trip]==phases and len({s['pid'] for s in trip})==len(trip),'restart order')
        for step in trip:
            name = f"{step['width']}-{step['seat']}-{step['phase']}.png"
            require(re.fullmatch(r'(320|390)-(hero|ally)-[a-z]+\.png', name) and name not in frames,'frame name')
            require(step['stopped'],'process survived')
            if 'clearance' in step:
                require(len(step['clearance'])==4 and min(step['clearance'])>=0,'insets')
                measured += 1
            else:
                require(plan['profile']=='cold','missing layout evidence')
            require(sha((WORK/tag/name).read_bytes())==step['frame'],'frame changed')
            frames[name] = step['frame']
            if 'edition' in step['before']:
                require(step['before']['edition']==digest and
                        (step['after'] is None or step['after']['edition']==digest), 'device edition')
                editions += 1
            else:
                require(plan['profile']=='cold','missing device edition')
    return dict(scope='Static cross-check only. Requires independent outcome inspection.', pins=pins,
                checker=sha(Path(__file__).read_bytes()), apk=pair['parent'], edition=version, wire=digest,
                browserObservations=len(browser['observations']), processes=len(frames),
                framesWithMeasuredInsets=measured, processesWithMeasuredEdition=editions, frames=frames)


if __name__=='__main__':
    print(json.dumps(compare(*sys.argv[1:]), sort_keys=True, indent=2))
