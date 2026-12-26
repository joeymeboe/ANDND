"""Reconcile an interrupted intent overtaken on main. No upload allowed."""
from pathlib import Path
from copy import deepcopy
import sys
import tempfile
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from repository import candidate as c, journal as j, transfer as tr
from repository.test_transfer import Local,reject


def competing(root):
    root.mkdir()
    c.git(root,'init','-q','--template=','--initial-branch=main')
    def commit(path):
        path.write_text('ok')
        c.git(root,'add',path.name)
        c.git(root,'-c','user.name=Example','-c','user.email=test@example.invalid','commit','-qm','Base')
        return c.oid(root,'rev-parse','HEAD')
    base=commit(root/'base.md')
    other=commit(root/'other.md')
    op='1'*64
    job=dict(base=base,tip='e'*40,state='intent',operation=op,tree='2'*40)
    job['intent']=tr.intent(job)
    peer=Local(root,root)
    d=root.parent
    reject(lambda:tr.advance(root,d,job,peer,reconcile=True),'Independent remote advance')
    assert job['state']=='stale' and job['observed']==other and peer.sends==0


def receipt(root,op):
    d,job=j.job_at(root,op)
    assert job['state']=='ready' and len(job['impact']['checks'])==1
    for mode in ('failed','missing','duplicate'):
        invalid=deepcopy(job)
        checks=invalid['impact']['checks']
        if mode=='failed':
            checks[0]['state']='failed'
        elif mode=='missing':
            checks.clear()
        else:
            checks.append(checks[0])
        reject(lambda:j.checked(root,invalid,d),'Incomplete, failed or duplicate')


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        competing(Path(tmp)/'source')
    if len(sys.argv)==2:
        receipt(Path.cwd(),sys.argv[1])
    print('PASS competing advance retained with no send and selected receipt checks')
