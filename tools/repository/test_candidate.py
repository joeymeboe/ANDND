"""Disposable joined-interface proof. Never reads game state or runs a gameplay engine."""
from pathlib import Path
import json
import sys
from tempfile import TemporaryDirectory
sys.path.insert(0,str(Path(__file__).resolve().parent))
import candidate as c


def exercise(parent):
    root=parent/'source'
    root.mkdir()
    c.git(root,'init','-q','--template=','--initial-branch=main')
    (root/'tools').mkdir()
    (root/'tests').mkdir()
    (root/'controller.md').write_text('baseline\n')
    (root/'.gitignore').write_text('/private/\n')
    (root/'tests/proof.py').write_text("""import json
from pathlib import Path
event=json.loads(Path('tools/event.json').read_text())
key=Path('tools/display.txt').read_text()
assert 12-event['damage']==8 and [event[key]]==[4]
print('PASS')
""")
    c.git(root,'add','--','controller.md','tests/proof.py','.gitignore')
    c.git(root,'-c','user.name=Test','-c','user.email=example@example.invalid','commit','-qm','Baseline')
    base=c.oid(root,'rev-parse','HEAD')
    (root/'controller.md').write_text('other work\n')
    index=c.git(root,'ls-files','--stage')
    (root/'tools/event.json').write_text('{"damage":4}')
    display=root/'tools/display.txt'
    display.write_text('damage')
    paths=['tools/event.json','tools/display.txt']
    def request(i):
        record=dict(task='case/'+str(i),revision='r1',owner='writer'+str(i),
                    base=base,outcome='Check shared damage record',checks={'test':'a'*64},
                    dependencies={},coupled=['case/'+str(1-i)],
                    **c.submission.manifest(root,base,[paths[i]],['tests/proof.py']))
        record['decision']=dict(accepted=True,by='reviewer',pin=c.submission.pin(record))
        return c.submission.direct(root,record,reviewer='reviewer')
    a,b=request(0),request(1)
    group=c.submission.candidates([b,a,b])[0]
    assert group==[a,b]
    with c.writer(root) as state:
        try:
            with c.writer(root):
                raise AssertionError('Competing writer')
        except BlockingIOError:
            pass
        def assemble(which,items):
            repo=parent/which
            c.start(repo,root,base)
            tree,names=c.assemble(root,repo,base,items)
            assert names==sorted(paths)
            assert (repo/'controller.md').read_text()=='baseline\n'
            return repo,tree,names
        repo,tree,names=assemble('clean',group)
        original=c.selection.RULES
        c.selection.RULES=(*original,c.selection.Check('combined',(*c.selection.PY,'tests/proof.py'),
                                                         tuple(paths),('tests/proof.py',)))
        try:
            first=c.check(repo,tree,names,state/'cache',state)
            assert first['checks'][0]['state']=='passed'
            cache=repo/'private/automation-evidence/success'
            check=c.check(repo,tree,names,cache,state)
            assert check['checks'][0]['state']=='reused'
            display.write_text('amount')
            changed=assemble('changed',[a,request(1)])
            try:
                c.check(*changed,cache,state)
            except ValueError as exc:
                assert 'Affected checks incomplete' in str(exc),str(exc)
            else:
                raise AssertionError('Stale input reused')
            assert c.git(root,'ls-files','--stage')==index
        finally:
            c.selection.RULES=original
    return dict(sources=paths, checks=['correct damage and one message','cache reused',
                'mismatched consumer refused','second writer refused','other draft excluded','index preserved'])


if __name__=='__main__':
    with TemporaryDirectory() as tmp:
        print(json.dumps(exercise(Path(tmp))))
