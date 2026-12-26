"""Assemble reviewed Git objects in a separate checkout. Never stage the shared folder."""
from contextlib import contextmanager
import fcntl
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from automation_checks import scope, selection, parity, run
from engine_registry import registry
from handoffs.store import require
from repository import submission


def git(repo,*args,data=None,env=None):
    result=subprocess.run(['git','-c','core.hooksPath=/dev/null','-c','core.autocrlf=false',
                           '-c','core.fsmonitor=false',*args],cwd=repo,input=data or b'',
                          env=env or submission._git_env(),capture_output=True,timeout=120)
    require(not result.returncode,'Local Git operation failed: '+args[0])
    return result.stdout


def oid(repo,*args,**kw):
    return submission._oid(git(repo,*args,**kw).decode().strip())


def atomic(file,record):
    with tempfile.NamedTemporaryFile(dir=file.parent,delete=False) as out:
        out.write(scope.encode(record)+b'\n')
        out.flush()
        os.fsync(out.fileno())
    os.replace(out.name,file)
    fd=os.open(file.parent,os.O_RDONLY|os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def local(root,name):
    p=root/'private'/name
    require(p.resolve()==p and p.is_relative_to(root/'private') and '..' not in p.parts,
            'Refusing a linked or nonprivate path')
    return p


@contextmanager
def writer(root):
    folder=local(root,'repository')
    folder.mkdir(mode=0o700,exist_ok=True,parents=True)
    fd=os.open(folder/'writer.lock',os.O_RDWR|os.O_CREAT|os.O_NOFOLLOW,0o600)
    try:
        fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
        yield folder
    finally:
        os.close(fd)


def start(repo,source,base):
    """Initialize a fresh checkout. Fetch only the requested public Git history."""
    submission._oid(base)
    repo.mkdir(mode=0o700)
    git(repo,'init','-q','--template=','--initial-branch=main')
    git(repo,'fetch','--no-tags','--no-recurse-submodules',source.as_uri(),base)
    git(repo,'update-ref','refs/heads/main',base)
    git(repo,'read-tree',base)


def changes(repo,parent,tree):
    return sorted(p.decode() for p in git(repo,'diff-tree','--no-renames','--name-only',
                                           '--no-commit-id','-r','-z',parent,tree,'--').split(b'\0') if p)


def independent(repo,old,new,group):
    """An incoming change is usable only after its own authority has been verified."""
    git(repo,'merge-base','--is-ancestor',old,new)
    incoming=changes(repo,old,new)
    guarded={'AGENTS.md','.gitignore','.gitattributes'}
    for r in group:
        guarded.update(r['inputs'])
        guarded.update(f['path'] for f in r['files'])
    require(not any(n in guarded or n.startswith(('tools/instructions/','tools/repository/'))
                    for n in incoming),'Changed input or conflict. Preserve both versions for review')
    return incoming


def assemble(root,repo,base,group):
    expected={}
    writes=[]
    for r in group:
        if r['base']!=base:
            independent(repo,r['base'],base,group)
        for f in r['files']:
            name=f['path']
            require(name not in expected,'Multiple writers')
            expected[name]=f
            old=git(repo,'ls-files','--stage','-z','--',':(literal)'+name)
            if f['before'] is None:
                require(not old,'File appeared since review')
            else:
                metadata,_,_=old.partition(b'\t')
                mode,blob,stage=metadata.decode().split()
                require(mode==f['before_mode'] and stage=='0' and
                        sha256(git(repo,'cat-file','blob',blob)).hexdigest()==f['before'],
                        'Base bytes or mode changed')
            if f['after'] is None:
                entry='0 '+'0'*len(base)
            else:
                path=root/name
                require(path.resolve()==path and path.is_file(),'File is absent or linked')
                content=path.read_bytes()
                require(sha256(content).hexdigest()==f['after'] and f['mode'] in ('100644','100755'),
                        'Unreviewed bytes or mode')
                blob=oid(repo,'hash-object','-w','--stdin',data=content)
                entry=f['mode']+' '+blob
            writes.append((entry+'\t'+name+'\0').encode())
    require(writes,'Empty candidate')
    git(repo,'update-index','-z','--index-info',data=b''.join(writes))
    tree=oid(repo,'write-tree')
    require(changes(repo,base,tree)==sorted(expected),'Unexpected diff')
    git(repo,'checkout-index','--all','--index')
    return tree,sorted(expected)


GENERATED='generated-engine-index'


def index_output(repo,paths):
    files=scope.snapshot(repo)
    data=registry.build(repo,files)
    page,summary=registry.prepare(repo,files,set(paths),data=data)
    return page if files.get(registry.OUTPUT)!=summary['digest'] else None


def include_generated(repo,tree,paths,group):
    """Only the named, independently reviewed generated file may extend the manifest."""
    pins=[r['checks'][GENERATED] for r in group if GENERATED in r['checks']]
    if not pins:
        return tree,paths
    name=registry.OUTPUT
    require(name not in paths and len(pins)==1,'Ambiguous generated output')
    data=index_output(repo,paths)
    require(data and sha256(data).hexdigest()==pins[0],'Changed generated content requires review')
    require((repo/name).is_file() and (repo/name).resolve()==repo/name,'Invalid generated path')
    (repo/name).write_bytes(data)
    git(repo,'add','--',name)
    return oid(repo,'write-tree'),sorted([*paths,name])


def inspect(repo,paths):
    """Scope impact to the candidate. Compare generated bytes in memory, never add them."""
    files=scope.snapshot(repo)
    chosen,uncovered=selection.select(repo,files,set(paths))
    engines={'direct':[],'downstream':[]}
    if any(p.startswith(('tools/engine_registry/catalog/', 'game/','campaign/','android/'))
           or p in ('TODO.md',registry.OUTPUT) for p in paths) or any((repo/registry.CATALOG).glob('*.json')):
        data=registry.build(repo,files)
        engines=registry.affected(data,set(paths))
        if engines['direct'] or registry.OUTPUT in paths:
            _,summary=registry.prepare(repo,files,set(paths),data=data)
            require(files.get(registry.OUTPUT)==summary['digest'],
                    'Generated engine index differs. Regenerate in isolation and include it in review')
        chosen,uncovered,impact=parity.expand(data,set(paths),chosen,uncovered,browser=bool(parity.browser_env()))
        require(not impact['unavailableControls'],'Missing required control evidence')
    return files,chosen,dict(paths=paths,engines=engines,selected=[c.name for c in chosen],
                             needsOwnerEvidence=sorted(uncovered))


def require_clean(repo,tree):
    require(oid(repo,'write-tree')==tree and not git(repo,'diff-files','--name-only','-z')
            and not git(repo,'ls-files','--others','--exclude-standard','-z'),
            'Candidate changed during verification')


def check(repo,tree,paths,cache,run_path):
    files,chosen,impact=inspect(repo,paths)
    results=[]
    # Only pass exact matching public check receipts. Never copy a private tree.
    (repo/'private').mkdir(mode=0o700,exist_ok=True)
    dest=repo/'private/automation-evidence/success'
    dest.mkdir(mode=0o700,parents=True,exist_ok=True)
    for c in chosen:
        if c.name=='gear' or c.name in parity.REGISTERED:
            continue
        key=run.check_key(c,files,None,repo)
        origin=cache/(key+'.json')
        cached=run.cached(origin,key)
        if cached and not (dest/origin.name).exists():
            scope.store(dest/origin.name,scope.load(origin))
    if chosen:
        results,stopped=run.run_checks(repo,run_path,files,chosen)
        require(not stopped and len(results)==len(chosen) and
                all(c['state'] in ('passed','reused') for c in results),'Affected checks incomplete')
    require_clean(repo,tree)
    return dict(impact,checks=[{k:c[k] for k in ('name','state','key','output')} for c in results])
