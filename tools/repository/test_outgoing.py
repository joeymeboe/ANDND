"""Create disposable Git objects. Never add or read files from a working index."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile

sys.path.insert(0,str(Path(__file__).resolve().parent))
from outgoing import audit


def exercise(repo):
    env = {k:v for k,v in os.environ.items() if not k.startswith('GIT_')}
    env.update(GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM='1', GIT_ALLOW_PROTOCOL='none',
               GIT_AUTHOR_NAME='Example', GIT_COMMITTER_NAME='Example',
               GIT_AUTHOR_EMAIL='example@test.invalid', GIT_COMMITTER_EMAIL='example@test.invalid')

    def git(*args, data=b''):
        return subprocess.check_output(['git','-c','core.ignoreCase=false', *args],
                                       cwd=repo, input=data, env=env).decode().strip()

    def commit(parent, edits, message=b'Synthetic'):
        git('read-tree',parent or '--empty')
        stream = b''
        for path, content in edits.items():
            if content is None:
                info = '0 ' + '0'*40
            else:
                mode, body = content if isinstance(content,tuple) else ('100644',content)
                info = mode + ' ' + git('hash-object','-w','--stdin',data=body)
            stream += (info+'\t'+path+'\0').encode()
        git('update-index','-z','--index-info',data=stream)
        return git('commit-tree',git('write-tree'),*(['-p',parent] if parent else []),data=message)

    def tag(tip, note):
        return git('mktag',data=(f'object {tip}\ntype commit\ntag android-v0.174\n'
                    'tagger Example <example@test.invalid> 1700000000 +0000\n\n').encode()+note+b'\n')

    git('init','--quiet','--template=','--object-format=sha1')
    rules = b'draft/\n'
    base = commit(None,{'.gitignore':rules,'tools/a.py':b'pass\n'})
    clean = commit(base,{'tools/a.py':None,'tools/b.py':b'pass\n'})
    final = commit(clean,{'tools/c.md':b'reviewed'})
    good_tag = tag(final,b'Published example')
    proof = audit(repo,base,final,tag=good_tag)
    assert proof['commits']==2 and proof['files']==3 and proof['tagRef']=='refs/tags/android-v0.174'
    assert proof['tree']==git('rev-parse',final+'^{tree}')
    assert audit(repo,final,final,tag=good_tag)['commits']==0
    secret = b'gh' + b'p_' + b'Y'*40
    leak = commit(base,{'tools/temp.py':secret})
    erased = commit(leak,{'tools/temp.py':None})
    assert git('rev-parse',erased+'^{tree}')==git('rev-parse',base+'^{tree}')
    refused = [
        (base,erased,None,'sensitive'),
        (base,commit(base,{},secret),None,'sensitive'),
        (base,commit(base,{'private/hidden.md':b'a'}),None,'path'),
        (base,commit(base,{'tools/link.py':('120000',b'a.py')}),None,'link'),
        (base,commit(base,{'tools/A.py':b'pass\n'}),None,'path'),
        (base,commit(base,{'.gitignore':b'', 'draft/a.py':b'a'}),None,'ignored'),
        (base,commit(base,{'.gitignore':rules+b'tools/\n'}),None,'ignored'),
        (base,commit(base,{'game/scene.bin':b'new'}),None,'binary'),
        (base,commit(base,{'tools/'+secret.decode()+'.md':b'a'}),None,'sensitive'),
        (base,final,tag(final,secret),'sensitive'),
        (base,clean,good_tag,'target'),
        (final,base,None,'incomplete'),
        ('HEAD',final,None,'object IDs'),
    ]
    for old,new,annotation,expected in refused:
        try:
            audit(repo,old,new,tag=annotation)
        except ValueError as error:
            assert expected in str(error) and secret.decode() not in str(error), str(error)
        else:
            raise AssertionError('unsafe range passed')
    print(f'Clean move, tag and tag-only accepted. {len(refused)} unsafe or uncertain ranges held.')


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        exercise(Path(tmp))
