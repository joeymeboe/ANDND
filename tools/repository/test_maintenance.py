"""Local CLI handoff. Use one disposable checkout and no transport."""
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parent))
import maintain as m


def exercise(root):
    def call(*args):
        return m.dispatch(root,m.cli().parse_args(args))

    def refuse(reason,*args):
        try:
            call(*args)
        except ValueError as exc:
            assert reason.lower() in str(exc).lower(),str(exc)
            return
        raise AssertionError('Unjustified action')

    c=m.c
    c.git(root,'init','-q','--template=','--initial-branch=main')
    (root/'.gitignore').write_text('/private/\n')
    (root/'README.md').write_text('draft\n')
    c.git(root,'add','--','README.md','.gitignore')
    c.git(root,'-c','user.name=Fixture','-c','user.email=review@example.invalid','commit','-qm','Test')
    (root/'README.md').write_text('ready\n')
    (root/'private').mkdir()
    (root/'private/proof.md').write_text('observed\n')
    options=['propose','--batch','demo','--task','example/1','--revision','1','--owner','writer',
             '--reviewer','reviewer','--file','README.md','--outcome','Update instructions',
             '--check','observed=private/proof.md']
    stop=root/'private/demo/PAUSE'
    stop.parent.mkdir()
    with patch.object(m.tr,'Remote',side_effect=AssertionError('unexpected transfer')):
        stop.touch()
        refuse('held',*options)
        stop.unlink()
        req=call(*options)
        assert not call('status')['jobs']
        refuse('reviewer','accept',req['request'],'--pin',req['pin'],'--reviewer','writer')
        decision=call('accept',req['request'],'--pin',req['pin'],'--reviewer','reviewer')
        assert not call('status')['jobs']
        job=call('integrate',decision['descriptor'])
        op=job['operation']
        assert job['state']=='ready'
        refuse('disabled','send',op)
        refuse('rehearsal','enable')
        refuse('uncertain','reconcile',op)
        stop.touch()
        refuse('held','integrate',decision['descriptor'],'--send')
        stop.unlink()
        marker=(root/req['request']).parent/'revoked'
        marker.touch()
        refuse('revoked','integrate',decision['descriptor'])
        assert not call('status')['enabled']
    print('PASS scoped proposal, decision, denial, local integration, hold and revocation without transport')


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        exercise(Path(tmp))
