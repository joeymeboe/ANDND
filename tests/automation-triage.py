"""Round-trip the human decision boundary using fake note IDs."""
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

tools=Path(__file__).resolve().parents[1]/'tools/automation_checks'
sys.path.insert(0,str(tools))
from triage import join,prepare,markdown

audit={'start':'2026-12-25T12:45:00-07:00','endExclusive':'2026-12-25T16:45:00-07:00',
       'trees':{'one':{'byAgent':{'helper':1},'solutions':[
    dict(id='a',sources=[dict(task='1.a')],status='implemented',repeat='Already reported'),
    dict(id='b',sources=[dict(task='2.b',origin='notes.json@1',agent='helper',inferred=False)],
         status='proposed',repeat='Inspect subject')]}}}
draft=prepare(audit)
assert len(draft['areas'])==2 and draft['decisions']==[['b','','Inspect subject','','']]
decision=['b','held','Inspect subject','proof.md','Needs a reviewed link']
area=['one','1 2','Joint check','proof.md','Reference only']
with TemporaryDirectory() as tmp:
    root=Path(tmp)
    proof=root/'proof.md'
    proof.write_text('Public synthetic proof')
    valid=dict(draft,areas=[area],decisions=[decision])
    result=join(audit,valid,root)
    assert result['areas']['Joint check']['solutions']==['a','b']
    assert result['results']==dict(held=1) and 'Inspect subject' in '\n'.join(markdown(result,root,root))
    for invalid in [draft,dict(areas=[area],decisions=[decision]),dict(valid,areas=[]),dict(valid,areas=[area,area]),
                    dict(valid,decisions=[decision,decision]),dict(valid,decisions=[]),
                    dict(valid,decisions=[['old',*decision[1:]]]),
                    dict(valid,decisions=[decision[:3]+['../outside','Reason']])]:
        try:
            join(audit,invalid,root)
        except ValueError:
            continue
        raise AssertionError('Should have refused an incomplete, unsafe or stale decision')

    # Run the CLI with an isolated project root. No real reviews or inputs are opened.
    script=root/'tools/automation_checks/triage.py'
    script.parent.mkdir(parents=True)
    shutil.copyfile(tools/'triage.py',script)
    src=root/'audit.json'
    src.write_text(json.dumps(audit,indent=2)+'\n')
    dest=root/'private/new'
    template=root/'private/template'
    choices=template/'review-input.json'
    review=dest/'review.json'

    def cli(*args, error=None):
        p=subprocess.run([sys.executable,'-B',script,src,*args],capture_output=True,text=True)
        if error:
            assert p.returncode and error in p.stderr and 'Traceback' not in p.stderr,p.stderr
        else:
            assert not p.returncode,p.stderr

    cli(template)
    form=json.loads(choices.read_bytes())
    assert form['auditSha256']==sha256(src.read_bytes()).hexdigest()
    choices.write_text(json.dumps(dict(form,areas=[area],decisions=[decision])))
    cli(choices,dest)
    saved=json.loads(review.read_bytes())
    assert saved['auditSha256']==form['auditSha256']
    assert saved['decisionsSha256']==sha256(choices.read_bytes()).hexdigest()
    original={p:p.read_bytes() for p in (choices,src,review,dest/'review.md',proof)}
    cli(choices,dest,'--check')
    cli(choices,dest,error='File exists')
    for field,value in [('start','earlier'),('endExclusive','later'),('byAgent',{'other':1}),
                        ('origin','notes.json@8'),('agent','other'),('inferred',True),('task','2.z')]:
        altered=deepcopy(audit)
        tree=altered['trees']['one']
        target=altered if field in altered else tree if field in tree else tree['solutions'][1]['sources'][0]
        target[field]=value
        src.write_text(json.dumps(altered,indent=2)+'\n')
        cli(choices,dest,'--check',error='Audit differs')
    cli(choices,root/'private/not-created',error='Audit differs from the draft')
    assert not (root/'private/not-created').exists()
    src.write_bytes(original[src])

    # The rendered fields and solution IDs can stay the same even if a source file changed.
    for path, error in [(src,'Audit differs'),(choices,'Decisions differ'),
                       (proof,'proof.md'),(dest/'review.md','Rendered review differs')]:
        path.write_bytes(original[path]+b' ')
        cli(choices,dest,'--check',error=error)
        path.write_bytes(original[path])
    legacy={k:v for k,v in saved.items() if k not in ('auditSha256','decisionsSha256')}
    review.write_text(json.dumps(legacy))
    cli(choices,dest,'--check',error='unpinned review')
    assert review.read_text()==json.dumps(legacy)
    review.write_bytes(original[review])
    cli(choices,dest,'--check')
    assert all(p.read_bytes()==data for p,data in original.items())
print('PASS audit, decisions, source provenance, stale and unpinned review refusal, read-only checks')
