"""Optional, release-owner-only source tags. Never runs or retries delivery."""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
from xml.etree import ElementTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from handoffs.store import require, digest
from repository import candidate as c, destination, journal, outgoing, submission, transfer

MANIFEST = 'android/AndroidManifest.xml'
UNIT = 'campaign/andnd-zerotier.service'
TRUST = 'tools/architecture_audit/guidance/trust.json'
LABELS = {'PUBLISHED', 'VERIFIED', 'INSTALLED'}
ROOTS = ('game/', 'campaign/', 'android/', 'tools/handoffs/',
         'tools/architecture_audit/guidance/', 'tools/release/')
SOURCES = re.compile(r'\.(?:[cm]?js|ts|css|html|java|kt|sh|py|json|xml|notes|c|cpp|wasm|svg|service)$')

# Run only from the trusted enrolled release root. Reuse the exact signed review
# and its fingerprint callback. No deployment, stage creation or service action.
SNAPSHOT = r"""
const gate=require('./tools/architecture_audit/guidance/gate.cjs');
const policy=require('./tools/architecture_audit/guidance/release.cjs');
const {hash}=require('./tools/architecture_audit/guidance/policy.cjs');
const read=gate.read, json=k=>JSON.parse(read(k)), pins=json(policy.trust);
const n=Number(process.argv[1]),dir=policy.directory(n),unit='campaign/andnd-zerotier.service';
const build=json(dir+'review/build.json'),signed=json(dir+'review/signed.json');
const files={},delta=json(dir+'delta.json'),state=json('private/release-pipeline/runner/current.json');
const assert=require('node:assert/strict');
assert.equal(hash(read(dir+'review/build.json')),pins.enrolled);
assert.equal(hash(read(dir+'review/signed.json')),pins.enrolledSigned);
const {plan}=policy.verify('signed',{}, {...gate,pins,fingerprint:normalize=>gate.fingerprint(inputs=>{
  assert.equal(inputs[unit],build.selected);
  normalize(inputs);
  assert.equal(inputs[unit],build.before);
  Object.assign(files,inputs);
})});
assert.deepEqual(plan,state.plan);
assert.equal(plan.code,n);
assert.equal(plan.inputs,build.inputs);
assert.equal(hash(read(dir+'delta.json')),build.proofs[dir+'delta.json']);
assert.deepEqual(require('./tools/release/delta.cjs').snapshot().sources,delta.sources);
Object.assign(files,delta.sources);
for(const [file,pin] of Object.entries(build.proofs))if(!file.startsWith('private/'))files[file]=pin;
files[policy.trust]=hash(read(policy.trust));
for(const file of require('node:fs').readdirSync('android/res',{recursive:true,withFileTypes:true})){
  if(file.isDirectory())continue;
  const key=require('node:path').relative(process.cwd(),file.parentPath+'/'+file.name);
  files[key]=hash(read(key));
}
console.log(JSON.stringify({code:n,version:plan.version,scope:signed.scope,original:state.original,
  prior:plan.prior,inputs:plan.inputs,selected:build.selected,before:build.before,files,
  submission:state.submission,apk:signed.apk,build:pins.enrolled,signed:pins.enrolledSigned}));
"""


def _live(root, code):
    """The runner verifies feed bytes, matching package and the latest phone label."""
    require('ANDND_AUDIT_53' not in os.environ and root==Path(__file__).resolve().parents[2],
            'Only the enrolled operator checkout can capture')

    def read(*cmd):
        proc=subprocess.run(cmd,cwd=root,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL,timeout=120)
        require(proc.returncode==0,'Release evidence unavailable or changed')
        return proc.stdout.decode().strip()

    receipt=read(sys.executable,'-I','-B','tools/release/runner.py','status').split()
    require(len(receipt)==3 and receipt[0]==f'0.{code}' and receipt[1] in LABELS,
            'No matching release receipt')
    return receipt, json.loads(read('node','-e',SNAPSHOT,str(code)))


def _source(root, operation):
    d, job=journal.job_at(root,operation)
    repo=d/'repo'
    tip=submission._oid(job['tip'])
    tree=c.oid(repo,'rev-parse',tip+'^{tree}')
    require(job['state']=='verified' and job['retrieval']['tree']==tree==job['tree']
            and job['scan']['tree']==tree and job['scan']['tip']==tip
            and job['scan']['base']==job['base']==c.oid(repo,'rev-parse',tip+'^')
            and MANIFEST in job['impact']['paths'], 'Need the verified versioning commit')
    return repo,job


def _receipt(code, receipt, proof):
    version=f'0.{code}'
    require(receipt[0]==version==proof['version'] and proof['code']==code
            and proof['prior']==code-1 and proof['scope']==f'enrolled-{code}'
            and receipt[1] in LABELS and receipt[2]==proof['apk']==proof['submission'],
            'Unpublished, development or mismatched package')
    for field in ('original','inputs','before','selected','apk','build','signed'):
        submission._sha(proof[field])
    files=proof['files']
    require({UNIT, MANIFEST, TRUST}<=files.keys() and files[UNIT]==proof['before'],
            'Incomplete versioned source')


def _reserve(root,d,code):
    path=d/'snapshot.json'
    if not path.exists():
        receipt,proof=_live(root,code)
        _receipt(code,receipt,proof)
        d.mkdir(mode=0o700,parents=True,exist_ok=True)
        c.atomic(path,dict(receipt=receipt,proof=proof,pin=digest([receipt,proof])))
    record=journal.load(root,str(path.relative_to(root)))
    receipt,proof=record['receipt'],record['proof']
    require(record['pin']==digest([receipt,proof]),'Changed publication snapshot')
    _receipt(code,receipt,proof)
    return receipt,proof


def _snapshot(repo, job, code, receipt, proof):
    _receipt(code,receipt,proof)
    version=proof['version']
    files=proof['files']
    tip=job['tip']
    raw=c.git(repo,'cat-file','blob',tip+':'+MANIFEST)
    old=c.git(repo,'cat-file','blob',job['base']+':'+MANIFEST)
    ns='{http://schemas.android.com/apk/res/android}'
    manifest=ElementTree.fromstring(raw)
    require(manifest.tag=='manifest' and manifest.get('package')=='io.joey.briarwick'
            and manifest.get(ns+'versionCode')==str(code) and manifest.get(ns+'versionName')==version
            and c.sha256(old).hexdigest()==proof['original']
            and raw==old.replace(f'versionCode="{code-1}"'.encode(),f'versionCode="{code}"'.encode())
                       .replace(f'versionName="0.{code-1}"'.encode(),f'versionName="{version}"'.encode()),
            'Different manifest or application')
    for path in submission._tree(repo,tip):
        if ((path.startswith(ROOTS) and SOURCES.search(path)) or path.startswith('android/res/')
                or (path.startswith(('game/','campaign/')) and path.endswith(('.bin','.ttf')))):
            require(path in files,'Unaccounted release input')
    original=submission._original(repo,tip,files)
    service=original[UNIT][0]
    require(service in (proof['before'],proof['selected']), 'Unreviewed service version')
    expected={**files,UNIT:service}
    require(all(original[k][0]==submission._sha(h) for k,h in expected.items()),
            'Release input differs from source commit')
    return dict(code=code,version=proof['version'],tip=tip,tree=job['tree'],source=job['operation'],
                inputs=proof['inputs'],manifest=files[MANIFEST],inventory=digest(expected),
                service=service,build=proof['build'],signed=proof['signed'],apk=proof['apk'],
                receipt=receipt[1],ref='refs/tags/android-v'+proof['version'])


def _message(pin):
    return (f"object {pin['tip']}\ntype commit\ntag android-v{pin['version']}\n"
            f"tagger joeymeboe <{journal.EMAIL}> {pin['created']} +0000\n\n"
            f"ANDND Android {pin['version']}\n").encode('ascii')


def _advance(root,d,job,reconcile):
    pin=job['pin']
    repo,source=_source(root,pin['source'])
    require(pin['tree']==source['tree'] and pin['tip']==source['tip'], 'Changed source receipt')
    transfer.live_ready(root)
    ref=pin['ref']
    peer=transfer.Remote(root,repo,ref,purpose='tag')
    observed=peer.observe()
    if observed is None:
        if job['state']=='intent':
            require(reconcile,'Uncertain prior transfer. Reconcile without sending')
            job['attempt']+=1
            journal.save(d,job,state='ready',approval=digest([pin,job['attempt']]))
            return
        require(not reconcile,'No publication tag observed')
        with tempfile.TemporaryDirectory() as folder:
            # Confirm the exact source already belongs to remote main before
            # sending only the new tag object. Main may have advanced.
            tmp=Path(folder)
            head=transfer.Remote(root,repo).retrieve(tmp)
            c.git(tmp,'merge-base','--is-ancestor',pin['tip'],head)
            tag=c.oid(tmp,'mktag',data=_message(pin))
            scan=outgoing.audit(tmp,pin['tip'],pin['tip'],tag=tag)
            require(tag==pin['tag'] and scan['tagRef']==ref and scan['tree']==pin['tree'],
                    'Source or tag changed')
            journal.active(root,'publication')
            transfer.live_ready(root)
            sender=transfer.Remote(root,tmp,ref,purpose='tag')
            journal.save(d,job,state='intent',scan=scan)
            sender.send(tag)
    else:
        require(observed==pin['tag'],'Conflicting tag. Never overwrite')
    with tempfile.TemporaryDirectory() as folder:
        tmp=Path(folder)
        actual=peer.retrieve(tmp)
        require(actual==pin['tag'] and c.oid(tmp,'rev-parse',actual+'^{}')==pin['tip']
                and c.oid(tmp,'rev-parse',actual+'^{tree}')==pin['tree'],'Tag retrieval mismatch')
        if 'scan' not in job:
            job['scan']=outgoing.audit(tmp,pin['tip'],pin['tip'],tag=actual)
    journal.save(d,job,state='verified',retrieved=actual)


def run(root,code,*,owner,operation=None,approve=None,reconcile=False,reserve=False):
    """Chat 1 explicitly captures a receipt, then separately authorizes a tag."""
    require(owner=='chat1' and type(code) is int and code>0, 'Release owner required')
    require(sum((bool(reserve),operation is not None,approve is not None))==1
            and (not reconcile or approve is not None),'Specify one action')
    root=Path(root).resolve(strict=True)
    with c.writer(root):
        journal.active(root,'publication')
        d=c.local(root,f'repository/publications/{code}')
        path=d/'receipt.json'
        if reserve:
            receipt,proof=_reserve(root,d,code)
            return dict(state='reserved',version=proof['version'],receipt=receipt[1])
        if operation and not path.exists():
            repo,source=_source(root,operation)
            pin=_snapshot(repo,source,code,*_reserve(root,d,code))
            pin.update(created=int(time.time()),repository=destination.ID)
            pin['tag']=c.oid(repo,'hash-object','-t','tag','--stdin',data=_message(pin))
            journal.save(d,dict(pin=pin,attempt=0,approval=digest([pin,0])),state='ready')
        job=journal.load(root,str(path.relative_to(root)))
        pin=job['pin']
        require(pin['code']==code and pin['repository']==destination.ID
                and job['state'] in ('ready','intent','verified')
                and job['approval']==digest([pin,job['attempt']]), 'Changed tag receipt')
        if operation is not None:
            require(pin['source']==operation,'Version already reserved for a different source')
        else:
            require(approve==job['approval'],'Review the exact captured publication')
            if job['state']!='verified':
                _advance(root,d,job,reconcile)
        return dict(state=job['state'],ref=pin['ref'],source=pin['tip'],receipt=pin['receipt'],
                    tag=pin['tag'],approval=job['approval'])


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('action',choices=('reserve','capture','send','reconcile'))
    cli.add_argument('code',type=int)
    cli.add_argument('operation',nargs='?')
    cli.add_argument('--owner',choices=['chat1'],required=True)
    cli.add_argument('--approve')
    a=cli.parse_args()
    if (a.action=='capture')!=(a.operation is not None):
        cli.error('Capture needs the source operation. Send and reconcile need --approve.')
    try:
        print(json.dumps(run('.',a.code,owner=a.owner,operation=a.operation,
                             approve=a.approve,reconcile=a.action=='reconcile',reserve=a.action=='reserve')))
    except (OSError, ValueError, KeyError, TypeError, ElementTree.ParseError, subprocess.SubprocessError):
        cli.exit(1,'Tag held. Check local source, publication and transfer receipts. Never resend the APK.\n')
