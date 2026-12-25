"""Run the private intake and two isolated workers, returning only approved counts."""
from hashlib import sha256
from pathlib import Path
from copy import deepcopy
import json
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from campaign.conversion import compile as src


def validate(ok):
    if not ok:
        raise ValueError('Verification failed')


def invoke(inputs,prior=None):
    result=subprocess.run(['node',str(ROOT/'tests/conversion-trials.cjs')],cwd=ROOT,
        input=src.encoded({**inputs,'prior':prior}),capture_output=True,timeout=30,check=False)
    validate(result.returncode==0 and result.stderr==b'')
    return json.loads(result.stdout,object_pairs_hook=src.unique)


def main():
    ledger,queue,texts=src.intake()
    expected=src.compile_reviews(ledger,queue,texts)
    blob=src.encoded(expected)
    path=src.PRIVATE/'checks.json'
    src.ensure_private(path)
    validate(blob==path.read_bytes())
    # Compiler executed twice in clean, separate Python processes.
    for _ in range(2):
        result=subprocess.run([sys.executable,'-B',str(ROOT/'campaign/conversion/compile.py')],
                              cwd=ROOT,capture_output=True,timeout=90,check=False)
        validate(result.returncode==0 and result.stderr==b'' and path.read_bytes()==blob)
    changes=[
        ('authority','automatic'),('trigger','wrong'),('pdf',0),('printed',0),('id','outside'),
        ('offset',-1),('pageHash','changed'),('stripHash','changed'),('limit',''),('extra','unreviewed'),
        ('check.dc',31),('check.dc',1),('check.ability','cha'),('check.kind','attack'),
        ('check.outcome','automatic'),('tests',[]),('check.advantage',1)
    ]
    refused=0
    def refuse(fn):
        nonlocal refused
        try:
            fn()
        except (KeyError,ValueError,TypeError,IndexError):
            validate(path.read_bytes()==blob)
            refused+=1
        else:
            raise ValueError('Expected refusal')
    for index,row in enumerate(ledger['rows']):
        for name,value in changes:
            test=deepcopy(ledger)
            obj=test['rows'][index]
            for part in name.split('.')[:-1]:
                obj=obj[part]
            obj[name.split('.')[-1]]=value
            refuse(lambda:src.compile_reviews(test,queue,texts))
        stale={**texts,row['pdf']:texts[row['pdf']]+'x'}
        refuse(lambda:src.compile_reviews(ledger,queue,stale))
        unit=f"u.pdf{row['pdf']:03}"
        promoted={**queue,'pages':{**queue['pages'],unit:{**queue['pages'][unit],'approved':True}}}
        refuse(lambda:src.compile_reviews(ledger,promoted,texts))
        no_matching_hint=deepcopy(queue['pages'][unit])
        for feature in list(no_matching_hint['requirements']):
            if feature.startswith('check.') and (feature!='check.ability' or row['check']['kind']!='skill'):
                del no_matching_hint['requirements'][feature]
        incomplete={**queue,'pages':{**queue['pages'],unit:no_matching_hint}}
        refuse(lambda:src.compile_reviews(ledger,incomplete,texts))
    for mutate in [lambda v:v['rows'].append(v['rows'][0]),lambda v:v['rows'].pop(),
                   lambda v:v.update(version=2),lambda v:v.update(queue='other'),
                   lambda v:v.update(approved=True),lambda v:v['rows'][0]['tests'][0].update(success=False)]:
        doc=deepcopy(ledger)
        mutate(doc)
        refuse(lambda:src.compile_reviews(doc,queue,texts))
    refuse(lambda:json.loads('{"id":1,"id":2}',object_pairs_hook=src.unique))
    refuse(lambda:src.atomic('../do-not-publish',b''))
    params={'batch':blob.decode(),'head':sha256(blob).hexdigest(),'review':ledger['rows']}
    first=invoke(params)
    check=invoke(params,first['traces'])
    validate(src.encoded(check)==src.encoded(first))
    n=len(ledger['rows'])
    validate(len(first['traces'])==2*n and first['refusals']==46*n)
    validate(len({c['check']['kind'] for c in expected['checks']})==4)
    # A malformed row with a sentinel must not surface in a diagnostic.
    sentinel='private-sentinel-f693'
    invalid={**params,'batch':sentinel+params['batch']}
    proc=subprocess.run(['node',str(ROOT/'tests/conversion-trials.cjs')],cwd=ROOT,
                        capture_output=True,input=src.encoded(invalid),timeout=30,check=False)
    validate(proc.returncode!=0 and not proc.stdout and proc.stderr==b'FAIL isolated trial verification\n')
    src.atomic('trials.json',src.encoded(first))
    src.ensure_private(src.PRIVATE/'trials.json')
    validate(src.read(src.PRIVATE/'trials.json')==first)
    validate(src.digest(src.STAGE/'queue/review-queue.json')==src.BASE)
    validate(path.read_bytes()==blob)
    # The only output path crossing the private boundary is this typed summary.
    return dict(checked=n,forms=4,builds=2,compilerRefusals=refused,
                expectedSuccesses=n,expectedFailures=n,traces=2*n,trialRefusals=first['refusals'],
                crossProcessRestores=4*n,approvedAreas=0,promotedPages=0,leakedDiagnostics=0)


if __name__=='__main__':
    try:
        summary=main()
        validate(set(summary)==set('checked forms builds compilerRefusals expectedSuccesses expectedFailures traces trialRefusals crossProcessRestores approvedAreas promotedPages leakedDiagnostics'.split()))
        validate(all(type(n) is int and 0<=n<100000 for n in summary.values()))
    except Exception:
        raise SystemExit('FAIL private input, conversion, refusal or replay checks. No details emitted.') from None
    print(json.dumps(summary,sort_keys=True))
