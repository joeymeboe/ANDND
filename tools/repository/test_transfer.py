"""Disposable transfer, recovery and scope tests. No network access."""
from hashlib import sha256
import json
import sys
from pathlib import Path
import tempfile
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from repository import transfer as tr, candidate as c, journal as j, submission as s


class Local(tr.Remote):
    def __init__(self,repo,remote):
        self.repo,self.ref,self.url=repo,tr.destination.MAIN,remote.as_uri()
        self.fault=None
        self.sends=0

    def command(self,repo,*args):
        return c.git(repo,*args)

    def send(self,tip):
        if self.fault=='before':
            raise ValueError('lost before send')
        self.sends+=1
        super().send(tip)
        if self.fault=='after':
            raise ValueError('lost after send')


def reject(fn,why):
    try:
        fn()
    except ValueError as exc:
        assert why in str(exc),str(exc)
    else:
        raise AssertionError('Expected '+why)


def fixture(home):
    root=home/'origin'
    root.mkdir()
    c.git(root,'init','-q','--initial-branch=main','--template=')
    (root/'.gitignore').write_text('/private/\n')
    (root/'README.md').write_text('old\n')
    (root/'guide.md').write_text('unchanged\n')
    c.git(root,'add','--','.gitignore','README.md','guide.md')
    def save():
        c.git(root,'-c','user.name=Fixture','-c','user.email=author@example.invalid','commit','-qm','Baseline')
        return c.oid(root,'rev-parse','HEAD')
    base=save()
    remote=home/'target'
    remote.mkdir()
    c.git(remote,'init','-q','--bare','--template=','--initial-branch=main')
    c.git(root,'push',remote.as_uri(),base+':refs/heads/main')
    c.git(root,'update-ref','refs/remotes/origin/main',base)
    (root/'private').mkdir()
    (root/'private/proof.json').write_text('{}')
    def receipt(name,body):
        (root/'README.md').write_text(body)
        checks={'fixture':'private/proof.json'}
        doc=j.proposal(root,name,'r1','writer','Change the guide',['README.md'],[],checks,{})
        doc['decision']={'by':'observer','accepted':True,'pin':s.pin(doc)}
        file='private/'+name+'.json'
        c.atomic(root/file,doc)
        source=dict(reviewer='observer',decision=file,checks=checks,dependencies={})
        path='private/'+name+'-request.json'
        c.atomic(root/path,dict(v=1,batch='fixture',sources=[source]))
        return path
    with c.writer(root) as folder:
        descriptor=receipt('change','new\n')
        first,job=j.prepare(root,folder,descriptor)
        initial=job['tip']
        assert j.prepare(root,folder,descriptor)[1]==job
        peer=Local(first/'repo',remote)
        (root/'private/proof.json').write_text('stale')
        reject(lambda:tr.advance(root,first,job,peer),'Evidence changed')
        (root/'private/proof.json').write_text('{}')
        peer.fault='before'
        reject(lambda:tr.advance(root,first,job,peer),'lost before')
        first,job=j.job_at(root,job['operation'])
        assert tr.advance(root,first,job,peer)['state']=='ready' and peer.sends==0
        peer.fault='after'
        reject(lambda:tr.advance(root,first,job,peer),'lost after')
        first,job=j.job_at(root,job['operation'])
        assert tr.advance(root,first,job,peer)['state']=='verified' and peer.sends==1
        # A different writer's staged and working changes must both survive.
        (root/'guide.md').write_text('unrelated staged\n')
        c.git(root,'add','guide.md')
        (root/'guide.md').write_text('unrelated live\n')
        tr.align(root,first,job)
        assert c.git(root,'show',':guide.md')==b'unrelated staged\n'
        assert (root/'guide.md').read_text()=='unrelated live\n'
        assert c.oid(root,'rev-parse','HEAD')==initial
        assert j.prepare(root,folder,descriptor)[1]['state']=='verified'
        # A reviewed revert is a new commit, and still needs a fresh acceptance.
        rev=receipt('revert','old\n')
        d,undo=j.prepare(root,folder,rev)
        separate=save()
        c.git(root,'push',remote.as_uri(),separate+':refs/heads/main')
        peer=Local(d/'repo',remote)
        reject(lambda:tr.advance(root,d,undo,peer),'Remote moved')
        assert peer.sends==0
        c.git(root,'update-ref','refs/remotes/origin/main',separate,initial)
        d,undo=j.prepare(root,folder,rev)
        peer=Local(d/'repo',remote)
        assert undo['base']==separate
        tr.advance(root,d,undo,peer)
        tr.align(root,d,undo)
        assert c.git(root,'show','HEAD:README.md')==b'old\n' and peer.sends==1
        assert c.git(root,'show','HEAD:guide.md')==b'unrelated staged\n'
        # A collision preserves both the remote revision and the proposed file.
        colliding=receipt('collision','mine\n')
        d,pending=j.prepare(root,folder,colliding)
        (root/'README.md').write_text('their independent version\n')
        c.git(root,'add','README.md')
        save()
        (root/'README.md').write_text('mine\n')
        reject(lambda:j.prepare(root,folder,colliding),'conflict')
        assert c.git(root,'show','HEAD:README.md')!=c.git(d/'repo','show','HEAD:README.md')
    return dict(faults=['before','after'],proposalCopies=1,revertCopies=1,staleApprovalHeld=True,
                unrelatedIndexPreserved=True,rebuiltAfterAdvance=True,conflictRetained=True)


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        print(json.dumps(fixture(Path(tmp))))
