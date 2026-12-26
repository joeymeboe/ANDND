"""Synthetic release evidence and disposable local Git only. No runner or phone."""
from hashlib import sha256
from pathlib import Path
import subprocess
import sys
import tempfile
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from repository import candidate as c, destination, journal, publication as p, transfer, windows
from repository.test_transfer import Local, reject
from handoffs.store import digest


def pin(data):
    return sha256(data).hexdigest()


def check(home):
    root=home/'fixture'
    root.mkdir()
    c.git(root,'init','-q','--initial-branch=main','--template=')

    def commit(files):
        for name,body in files.items():
            target=root/name
            target.parent.mkdir(parents=True,exist_ok=True)
            target.write_bytes(body)
        c.git(root,'add','--',*files)
        c.git(root,'-c','user.name=Example','-c','user.email=example@test.invalid',
              'commit','-qm','Example')
        return c.oid(root,'rev-parse','HEAD')

    prefix=b'<manifest xmlns:android="http://schemas.android.com/apk/res/android" '
    old=prefix+b'package="io.joey.briarwick" android:versionCode="173" android:versionName="0.173"/>'
    original=commit({'.gitignore':b'/private/\n',p.MANIFEST:old})
    files={p.MANIFEST:old.replace(b'173',b'174'),p.TRUST:b'{}',p.UNIT:b'selected',
           'game/fixture.js':b'example'}
    target=commit(files)
    later=commit({'README.md':b'Later change'})
    dev=commit({p.MANIFEST:files[p.MANIFEST].replace(b'briarwick',b'briarwick.debug')})
    ids=['fixture']
    operation=digest([ids,original])
    directory=journal.task_dir(root,operation)
    directory.mkdir(parents=True)
    repo=directory/'repo'
    c.start(repo,root,target)
    tree=c.oid(repo,'rev-parse',target+'^{tree}')
    job=dict(ids=ids,operation=operation,state='verified',tip=target,tree=tree,base=original,
             retrieval=dict(tree=tree),scan=dict(tip=target,tree=tree,base=original),
             impact=dict(paths=list(files)))
    journal.save(directory,job)
    before=pin(b'before')
    proof=dict(files={**{k:pin(v) for k,v in files.items()},p.UNIT:before},before=before,
               selected=pin(files[p.UNIT]),code=174,version='0.174',prior=173,scope='enrolled-174',
               inputs=pin(b'inputs'),original=pin(old),build=pin(b'build'),signed=pin(b'signed'),
               apk=pin(b'package'),submission=pin(b'package'))
    receipt=['0.174','PUBLISHED',proof['apk']]

    def snapshot(label='PUBLISHED', proposed=job, **change):
        return p._snapshot(root,proposed,174,[receipt[0],label,receipt[2]],{**proof,**change})

    for label in ('VERIFIED','INSTALLED'):
        assert snapshot(label)['receipt']==label
    reject(lambda:snapshot('PENDING'),'Unpublished')
    reject(lambda:snapshot(apk=pin(b'other')),'mismatched')
    reject(lambda:snapshot(proposed={**job,'tip':later,'base':target}),'manifest')
    reject(lambda:snapshot(proposed={**job,'tip':dev}),'application')
    reject(lambda:snapshot(files={**proof['files'],'game/fixture.js':pin(b'drift')}),'input differs')
    reject(lambda:snapshot(files={k:v for k,v in proof['files'].items() if k!=p.UNIT}),'Incomplete')
    reject(lambda:p.run(root,174,owner='other',operation=operation),'owner required')

    bare=home/'local.git'
    c.git(home,'init','-q','--template=','--bare',str(bare))
    c.git(root,'push','-q',bare.as_uri(),later+':refs/heads/main')
    conflict=home/'conflict.git'
    c.git(home,'clone','--bare','--quiet',str(bare),str(conflict))
    ref='refs/tags/android-v0.174'
    c.git(conflict,'update-ref',ref,later)
    calls=[]

    class MockRemote(Local):
        target=conflict

        def __init__(self,checkout,repo,ref=destination.MAIN,purpose='main'):
            assert checkout==root
            destination.check_ref(ref,purpose)
            super().__init__(repo,self.target)
            self.ref=ref

        def send(self,tip):
            assert self.ref==ref
            calls.append(tip)
            self.fault='after'
            super().send(tip)

    with patch.object(p,'_live',return_value=(receipt,proof)) as mock, \
         patch.object(transfer,'Remote',MockRemote),patch.object(transfer,'live_ready'):
        assert p.run(root,174,owner='chat1',reserve=True)['state']=='reserved'
        mock.side_effect=AssertionError('A reserved publication must survive later releases')
        capture=p.run(root,174,owner='chat1',operation=operation)
        assert capture==p.run(root,174,owner='chat1',operation=operation) and mock.call_count==1
        assert capture['source']==target and capture['ref']==ref
        action=lambda **kwargs:p.run(root,174,owner='chat1',approve=capture['approval'],**kwargs)
        reject(lambda:p.run(root,174,owner='chat1',approve=pin(b'wrong')),'exact captured')
        reject(action,'Conflicting tag')
        MockRemote.target=bare
        reject(action,'lost after send')
        result=action(reconcile=True)
        assert result['state']=='verified' and result['receipt']=='PUBLISHED'
        assert action()==result and calls==[result['tag']]
        assert c.oid(bare,'rev-parse',ref+'^{}')==target
        assert c.oid(bare,'rev-parse','refs/heads/main')==later
        assert windows._scope(root,target,later,['README.md'])['tree']==c.oid(bare,'rev-parse','refs/heads/main^{tree}')
        assert proof['apk'].encode() not in c.git(bare,'cat-file','tag',result['tag'])
    print('Reserved version, three receipt states, nine refusals, lost reply, one local tag and later Windows change passed.')


if __name__=='__main__':
    subprocess.run(['node','--check'],input=p.SNAPSHOT.encode(),check=True)
    with tempfile.TemporaryDirectory() as tmp:
        check(Path(tmp))
