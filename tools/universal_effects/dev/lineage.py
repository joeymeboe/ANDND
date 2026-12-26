"""Static byte-range reconciliation only. Never loads JavaScript or opens a save."""
import hashlib
import json
from pathlib import Path
import re
import sys
from zipfile import ZipFile

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
EVIDENCE=ROOT/'evidence/production/universal-effects/dev74'
WORK=ROOT/'private/universal-effects-dev74'


def require(ok,why):
    if not ok:
        raise ValueError(why)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def inspect(native,phone):
    require(re.fullmatch('native[0-9]+',native) and re.fullmatch('phone[0-9]+',phone),'invalid id')
    approval=(EVIDENCE/native/'acceptance.json').read_bytes()
    verdict=json.loads(approval)
    require(verdict['author']=='chat1' and verdict['reviewer']=='chat4' and verdict['accepted'] is True
            and not verdict['gaps'],'requires independent artifact acceptance')
    pins=verdict['pins']
    def record(name):
        raw=(EVIDENCE/name).read_bytes()
        require(sha(raw)==pins[name],name)
        return json.loads(raw)
    for version in (native,phone):
        plan=record(version+'/proposal.json')
        decision=record(version+'/review.json')
        test=record(version+'/result.json')
        require(decision['accepted'] is True and decision['reviewer']=='chat4' and
                test['proposal']==decision['proposal']==pins[version+'/proposal.json'] and
                test['review']==pins[version+'/review.json'],'unbound decision')
        if version==native:
            require(plan['phone']==phone and test['apk']==pins['ANDND-effects-dev74.apk'],'wrong build')
    require(test['exit']==0 and not test['observed']['errors'],'phone checks failed')
    apk=WORK/native/'ANDND-effects-dev74.apk'
    require(sha(apk.read_bytes())==pins[apk.name],'apk drift')
    with ZipFile(apk) as pkg:
        names=[x for x in pkg.namelist() if not x.startswith('META-INF/')]
        require(len(names)==len(set(names)) and all(n in pins or n=='resources.arsc' for n in names),'unknown package contents')
        require(all(sha(pkg.read(n))==pins[n] for n in names if n in pins),'changed program')
        assets={n[7:]:pkg.read(n) for n in names if n.startswith('assets/')}
    require(set(assets)==set(plan['outputs'])-{'browser.cjs','check.cjs','desktop.cjs'},'unexpected assets')
    desktop=(WORK/phone/'desktop.cjs').read_bytes()
    modules=[]
    for name,raw in {**assets,'desktop.cjs':desktop}.items():
        desc=plan['outputs'][name]
        require(sha(raw)==desc['sha256'] and len(raw)==desc['size'],'output drift')
        end=0
        for label,offset,size,digest in desc['ranges']:
            part=raw[offset:offset+size]
            require(offset==end and sha(part)==digest and len(part)==size,'range drift')
            end+=size
            if name=='effects.js' and label.startswith('campaign/'):
                require(label in plan['inputs'] and label not in plan['excluded'],'unapproved code')
                require(digest==plan['inputs'][label]['sha256'],'transformed effect module')
                modules.append(label)
        require(end==len(raw),'uncovered bytes')
    require(len(set(modules))==len(modules) and 'campaign/effect-steps/session/resolve.cjs' in modules,
            'missing or repeated resolver')
    shared=['creator.js','effects.js','session.js']
    expected=(HERE/'desktop.cjs').read_bytes().replace(b'/*map_data*/',json.dumps(assets['map.json'].decode()).encode())
    require(desktop==b"'use strict';\n"+b''.join(assets[x] for x in shared)+expected,'alternate validator')
    require(assets['worker.js'].count(b"importScripts(")==1 and
            b"importScripts('creator.js','effects.js','session.js','storage.js');" in assets['worker.js'],
            'unknown worker entry')
    peers=test['desktop']
    require(len(peers)==4 and {(x['seat'],x['width']) for x in peers}==
            {(k,w) for k in ('hero','ally') for w in (320,390)},'incomplete comparisons')
    for row in peers:
        observed=[v for v in test['observed']['observations'] if v['label']=='offline' and
                  (v['seat'],v['width'])==(row['seat'],row['width'])]
        require(len(observed)==1 and row['match'] and row['refused'] and row['ack']==2
                and row['head']==observed[0]['head'] and row['decisions']==observed[0]['serial'],'unmatched replica')
    return dict(task='6.1',scope='Static development identity and accepted browser receipts only',
                program=sha(Path(__file__).read_bytes()),acceptance=sha(approval),apk=pins[apk.name],
                desktop=sha(desktop),shared={k:sha(assets[k]) for k in shared+['map.json']},modules=modules,
                decisions=sum(v['decisions'] for v in peers),confirmed=sum(v['ack'] for v in peers),
                refused=sum(v['refused'] for v in peers),partyRoles=2,widths=[320,390])


if __name__=='__main__':
    print(json.dumps(inspect(*sys.argv[1:]),sort_keys=True,indent=2))
