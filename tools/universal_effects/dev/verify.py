"""Compare independent source decision with exact files before use. No discovery."""
import json, re, subprocess, sys
from pathlib import Path
from hashlib import sha256
root=Path(__file__).resolve().parents[3]
evidence=root/'evidence/production/universal-effects/dev74'
work=root/'private/universal-effects-dev74'
def check(test,why):
    if not test:raise ValueError(why)
def encode(obj):
    return (json.dumps(obj,sort_keys=True,indent=2)+'\n').encode()
def digest(data):
    return sha256(data).hexdigest()
def get(p,h=None):
    check(p.resolve(strict=True)==p and p.is_file(),'invalid file')
    raw=p.read_bytes()
    if h:check(digest(raw)==h,'unexpected source '+p.name)
    return raw
def read(name,approved=True):
    check(re.fullmatch('[a-z]+[0-9]+',name),'bad name')
    for marker in ('RESERVE','STOP','PAUSE'):
        for location in (root/'private/universal-effects-night',work):
            check(not (location/marker).exists(),'stopped')
    folder=evidence/name
    plan=get(folder/'proposal.json')
    doc=json.loads(plan)
    check(doc['author']=='chat1' and len(doc['excluded'])==26,'incorrect source')
    review=None
    if approved:
        review=get(folder/'review.json')
        d=json.loads(review)
        check(d['accepted'] is True and d['author']=='chat1' and d['reviewer']=='chat4' and
              d['proposal']==digest(plan) and d['gaps']==[],'not independently authorized')
    for key,item in doc['inputs'].items():
        check(key not in doc['excluded'],'excluded path')
        get(root/key,item['sha256'])
    artifacts={}
    for key,item in doc['outputs'].items():
        raw=get(work/name/key,item['sha256'])
        count=0
        for purpose,offset,size,expected in item['ranges']:
            check(purpose and offset==count and digest(raw[offset:offset+size])==expected,'range')
            count+=size
        check(count==len(raw)==item['size'],'incomplete coverage')
        artifacts[key]=raw
    return artifacts,doc,digest(plan),digest(review) if review else None

def run(name):
    arts,doc,proposal,review=read(name)
    report=evidence/name/'result.json'
    check(not report.exists(),'results already exist')
    phase=doc['phase']
    check(phase in ('creator','journey'),'not an isolated comparison')
    raw=arts['check.cjs'] if phase=='creator' else arts['journey.cjs']
    proc=subprocess.run(['/usr/bin/node','--disallow-code-generation-from-strings','--permission','-'],
                        input=raw,capture_output=True,env={},cwd='/',timeout=90)
    result=dict(phase=phase,proposal=proposal,review=review,exit=proc.returncode,program=digest(raw))
    if proc.returncode==0:
        result['observed']=json.loads(proc.stdout)
    else:
        result['failure']=[s[:200] for s in proc.stderr.decode().splitlines() if len(s)<500][:13]
    with report.open('xb') as f:f.write(encode(result))
    print(encode(result).decode()[:1200])
if __name__=='__main__':run(sys.argv[1])
