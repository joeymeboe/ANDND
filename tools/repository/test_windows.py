"""Synthetic Windows-style checkout and local-only Bazzite intake, no live metadata."""
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parent))
import windows as w


def run(folder):
    parent = Path(folder)
    remote, desk, host = parent/'target.git', parent/'Windows folder', parent/'Bazzite'
    env = {k:v for k,v in os.environ.items() if not k.startswith('GIT_')}
    env.update(GIT_CONFIG_GLOBAL=os.devnull,GIT_CONFIG_NOSYSTEM='1',GIT_ALLOW_PROTOCOL='file',
               GIT_TERMINAL_PROMPT='0')

    def git(repo,*args):
        return subprocess.check_output(['git','-c','user.name=Fixture',
            '-c','user.email=fixture@example.invalid',*args],cwd=repo,env=env,
            stderr=subprocess.PIPE)

    refused=[]
    def reject(case, fn, *args, **kwargs):
        try:
            fn(*args,**kwargs)
        except ValueError:
            refused.append(case)
        else:
            raise AssertionError(case)

    git(parent,'init','-q','--bare','--template=','--initial-branch=main',remote)
    git(parent,'init','-q','--template=','--initial-branch=main',desk)
    for name in ('core.autocrlf','core.ignoreCase'):
        git(desk,'config',name,'true')
    file = 'docs/one change.md'
    (desk/'docs').mkdir()
    (desk/'.gitattributes').write_bytes(b'* text=auto eol=lf\n*.bat text eol=crlf\n')
    (desk/'.gitignore').write_bytes(b'private/\n')
    (desk/'gradlew.bat').write_bytes(b'echo test\r\n')
    (desk/file).write_bytes(b'initial\r\n')
    git(desk,'add','--','.gitattributes','.gitignore','gradlew.bat',file)
    git(desk,'commit','-qm','Approved base')
    base=w._oid(desk,'HEAD')
    git(desk,'push',remote.as_uri(),base+':refs/heads/main')
    git(desk,'fetch',remote.as_uri(),'refs/heads/main:refs/remotes/origin/main')
    git(parent,'clone','--template=','--no-local',remote,host)
    reject('main',w.preflight,desk,base,[file])
    git(desk,'switch','-c','windows/docs')
    (desk/file).write_bytes(b'change\r\n')
    git(desk,'add','--',file)
    git(desk,'commit','-qm','Documentation')
    assert git(desk,'show','HEAD:'+file)==b'change\n'
    assert git(desk,'show','HEAD:gradlew.bat')==b'echo test\n'
    assert (desk/'gradlew.bat').read_bytes()==b'echo test\r\n'
    tip=w._oid(desk,'HEAD')
    proof=w.preflight(desk,base,[file])
    assert proof['state']=='offline' and 'refspec' not in proof
    assert proof['audit']['commits']==1 and proof['tip']==tip
    branch='refs/heads/windows/docs'
    def refs(argv, env):
        assert argv == ['git','ls-remote','--refs',w.destination.URL,w.destination.MAIN,branch]
        return git(desk,'ls-remote','--refs',remote.as_uri(),w.destination.MAIN,branch).decode()

    with patch.object(w.destination,'verify') as verify, \
            patch.object(w.destination,'transport',return_value=(['git'],env)), \
            patch.object(w.destination,'_read',refs):
        preflight=w.preflight(desk,base,[file],online=True)
        verify.assert_called_once_with(desk,branch,purpose='windows')
        assert preflight['state']=='available' and preflight['refspec']==tip+':'+branch
        git(desk,'push',remote.as_uri(),preflight['refspec'])
        again=w.preflight(desk,base,[file],online=True)
        assert again['state']=='already-present' and 'refspec' not in again
        git(desk,'switch','-c','windows/outside')
        (desk/'extra.md').write_bytes(b'outside\n')
        git(desk,'add','--','extra.md')
        git(desk,'commit','-qm','Outside scope')
        git(desk,'rm','extra.md')
        git(desk,'commit','-qm','Withdraw')
        reject('unassigned earlier path',w.preflight,desk,base,[file],online=True)
        (desk/'private').mkdir()
        (desk/'private/rejected.md').write_bytes(b'fixture')
        git(desk,'add','-f','--','private/rejected.md')
        git(desk,'commit','-qm','Refuse a private addition')
        reject('private addition',w.preflight,desk,base,[file,'extra.md','private/rejected.md'],online=True)
        assert verify.call_count==2
    assert not git(remote,'for-each-ref','refs/heads/windows/outside')
    assert w._oid(remote,'refs/heads/main')==base and w._oid(remote,branch)==tip

    diff=parent/'offer.patch'
    git(desk,'diff','--no-ext-diff','--no-textconv','--no-renames','--full-index',
        '--output='+str(diff),base,tip,'--',file)
    expected=sha256(diff.read_bytes()).hexdigest()
    reject('changed patch',w.review,host,base,[file],diff,'0'*64,parent/'invalid')
    reject('wrong scope',w.review,host,base,['other.md'],diff,expected,parent/'mismatch')
    out=parent/'review'
    accepted=w.review(host,base,[file],diff,expected,out)
    assert accepted['state']=='awaiting-review' and accepted['audit']['tree']==proof['audit']['tree']
    assert git(out,'show',':'+file)==b'change\n'
    assert git(host,'status','--porcelain')==b'' and w._oid(host,'HEAD')==base
    return dict(host=sys.platform,nativeWindows=False,remote='disposable file-only',
                account='simulated',crlfNormalized=True,ref=branch,repeat=again['state'],
                review=accepted['state'],exactTree=True,mainUnchanged=True,refusals=refused)


if __name__=='__main__':
    with TemporaryDirectory() as path:
        print(json.dumps(run(path),indent=2))
