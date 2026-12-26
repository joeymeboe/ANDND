"""Fast-forward transfer with a durable intent and independent retrieval. No release actions."""
from pathlib import Path
import os
import subprocess
import sys
import tempfile
import time
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from repository import candidate as c, journal, destination, outgoing
from handoffs.store import require, digest


class Remote:
    """Use the approved HTTPS identity. There is no configurable live endpoint."""
    def __init__(self,root,repo,ref=destination.MAIN,purpose='main'):
        self.root,self.repo,self.ref,self.purpose=root,repo,ref,purpose
        self.identity=destination.verify(root,ref,purpose=purpose)
        self.url=destination.URL

    def command(self,repo,*args):
        argv,env=destination.transport(repo)
        try:
            cmd=argv+['-c','core.hooksPath=/dev/null','-c','push.recurseSubmodules=no',*args]
            done=subprocess.run(cmd,env=env,capture_output=True,timeout=120,stdin=subprocess.DEVNULL)
        except (OSError,subprocess.SubprocessError):
            raise ValueError('Transport interrupted. Check the recorded intent before retrying') from None
        require(done.returncode==0,'Transport incomplete. Reconcile the original operation')
        return done.stdout

    def observe(self):
        result=self.command(self.repo,'ls-remote','--refs',self.url,self.ref)
        if not result:
            return None
        tip,ref=result.decode().rstrip('\n').split('\t')
        require(ref==self.ref,'Unexpected remote response')
        return c.submission._oid(tip)

    def send(self,tip):
        self.command(self.repo,'push','--porcelain','--no-follow-tags','--recurse-submodules=no',
                     self.url,tip+':'+self.ref)

    def retrieve(self,repo):
        c.git(repo,'init','--quiet','--bare','--template=')
        self.command(repo,'fetch','--no-recurse-submodules','--no-tags',self.url,self.ref)
        return c.oid(repo,'rev-parse','FETCH_HEAD')


def verify_remote(remote,job,*,reconcile=False):
    with tempfile.TemporaryDirectory() as temp:
        clone=Path(temp)
        observed=remote.retrieve(clone)
        if reconcile and observed not in (job['tip'],job['base']):
            # On an authorized read-only reconciliation, distinguish a genuine
            # competing fast-forward from incomplete or rewritten history.
            c.git(clone,'merge-base','--is-ancestor',job['base'],observed)
            new=c.git(clone,'rev-list',job['base']+'..'+observed,'--').splitlines()
            if job['tip'].encode() not in new:
                c.git(clone,'fsck','--no-dangling','--connectivity-only',observed)
                return dict(observed=observed,conflict=True)
        c.git(clone,'merge-base','--is-ancestor',job['tip'],observed)
        tree=c.oid(clone,'rev-parse',job['tip']+'^{tree}')
        require(tree==job['tree'],'Retrieved tree mismatch')
        c.git(clone,'fsck','--no-dangling','--connectivity-only',job['tip'])
        return dict(observed=observed,tree=tree,advanced=observed!=job['tip'])


def live_ready(root):
    state=c.local(root,'repository/enabled.json')
    require(state.exists(),'Source transfers disabled')
    enabled=c.scope.load(state)
    require(enabled==dict(v=1,repository=destination.ID,ref=destination.MAIN,
                          owner=destination.OWNER,enabled=True),'Unrecognized transfer scope')


def advance(root,d,job,peer=None,*,reconcile=False):
    """One operation only. A first read after an uncertain send never repeats that send."""
    if job['state']=='verified':
        return job
    require(job['state'] in ('ready','intent','stale'),'Candidate not ready')
    live=peer is None
    if live and not reconcile:
        live_ready(root)
    repo=d/'repo'
    pending=job['state']=='intent'
    if not pending:
        journal.checked(root,job,d)
    else:
        require(job.get('intent')==intent(job),'Changed pending intent')
    if live:
        peer=Remote(root,repo)
    observed=peer.observe()
    if observed==job['tip'] or pending and observed!=job['base']:
        verified=verify_remote(peer,job,reconcile=reconcile)
        if verified.get('conflict'):
            journal.save(d,job,state='stale',observed=verified['observed'],reconciled=verified)
            raise ValueError('Independent remote advance. Review incoming work and rebuild')
        journal.save(d,job,state='verified',retrieval=verified,finished=int(time.time()))
        return job
    if observed!=job['base']:
        journal.save(d,job,state='stale',observed=observed)
        raise ValueError('Remote moved. Review incoming work before rebuilding, never force')
    if pending:
        journal.save(d,job,state='ready',reconciled=observed)
        return job
    if reconcile:
        return job
    require(job['state']=='ready','Resolve stale history first')
    require(c.oid(root,'rev-parse','HEAD')==observed,'Local branch changed since review')
    require(c.git(root,'symbolic-ref','HEAD').strip()==destination.MAIN.encode(),'Expected main')
    require(job['scan']==outgoing.audit(repo,job['base'],job['tip']),'Range policy changed')
    if live:
        live_ready(root)
        # The local account must still match, even after a long offline check.
        destination.check_ref(peer.ref,peer.purpose)
    journal.source(root,job)
    journal.save(d,job,state='intent',intent=intent(job),attempts=job.get('attempts',0)+1)
    peer.send(job['tip'])
    verified=verify_remote(peer,job)
    journal.save(d,job,state='verified',retrieval=verified,finished=int(time.time()))
    return job


def intent(job):
    return digest([job['operation'],destination.ID,destination.MAIN,job['base'],job['tip'],job['tree']])


def align(root,d,job):
    """Advance only matching index entries and local refs. Never write working files."""
    require(job['state']=='verified' and job.get('retrieval',{}).get('observed')==job['tip'],
            'Need an exact confirmed transfer')
    old,new=job['base'],job['tip']
    require(c.git(root,'symbolic-ref','HEAD').strip()==destination.MAIN.encode(),'Expected main')
    current=c.oid(root,'rev-parse','HEAD')
    require(current in (old,new),'Reconcile local advancement separately')
    origin='refs/remotes/origin/main'
    tracking=c.oid(root,'rev-parse',origin)
    require(tracking in (old,new),'Unexpected tracking branch')
    if current==new and tracking==new and job.get('aligned'):
        return job
    repo=d/'repo'
    if current==old:
        journal.checked(root,job,d)
    require(c.oid(repo,'rev-parse',new+'^')==old and c.oid(repo,'rev-parse',new+'^{tree}')==job['tree'],
            'Candidate history differs')
    paths=c.changes(repo,old,new)
    require(paths==job['impact']['paths'],'Unexpected local changes')
    # The shared engine page may also include other chats' unsubmitted work.
    # Its scoped index bytes were independently reviewed and are never copied over the live page.
    ordinary=[p for p in paths if not (job.get('generated') and p==c.registry.OUTPUT)]
    require(c.submission._live(root,ordinary)==c.submission._original(repo,new,ordinary),
            'Newer working files preserved. Reconcile before alignment')
    before,after=(c.submission._tree(repo,rev) for rev in (old,new))
    def index_check():
        entries={}
        for row in c.git(root,'ls-files','--stage','-z').split(b'\0')[:-1]:
            fields,name=row.split(b'\t',1)
            mode,blob,stage=fields.decode().split()
            require(stage=='0','Index needs conflict resolution')
            entries[name.decode()]=(mode,'blob',blob)
        for name in paths:
            require(entries.get(name) in (before.get(name),after.get(name)),
                    'Preserve independent staged changes')
    index_check()
    c.git(root,'fetch','--no-tags','--no-write-fetch-head','--no-recurse-submodules',
          '--no-auto-maintenance',repo.as_uri(),new)
    index_check()
    rows=[]
    for name in paths:
        entry=after.get(name)
        fields=entry[0]+' '+entry[2] if entry else '0 '+'0'*len(old)
        rows.append((fields+'\t'+name+'\0').encode())
    c.git(root,'update-index','-z','--index-info',data=b''.join(rows))
    updates=''.join('update '+ref+' '+new+' '+prior+'\n' for ref,prior in
                    [(destination.MAIN,current),(origin,tracking)])
    c.git(root,'update-ref','--stdin',data=updates.encode())
    require(c.oid(root,'rev-parse','HEAD')==new,'Ref update incomplete')
    journal.save(d,job,aligned=True)
    return job
