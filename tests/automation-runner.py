"""Exercise the ordinary report trigger in a tiny, disposable, offline checkout."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from automation_checks import selection, scope, run


def selected(*paths):
    cases, uncovered = selection.select(ROOT, {}, set(paths))
    return {case.name for case in cases}


assert selected('campaign/offline/worker.js') == {'journey'}
assert selected('campaign/offline/runtime/entry.cjs') == {'history'}
assert selected('tools/automation_checks/triage.py') == {'triage'}
assert {'gear', 'impact', 'registry', 'loadout'} <= selected('game/hero-assets.js')
assert selected('tools/automation_checks/gear-proof.cjs') == {'gear','impact','captures'}
assert not selected('game/unrelated.js')
assert selected('tools/automation_checks/meter.py') == {'audit','meter'}
assert selected('campaign/session-powers43.cjs') == {'focus','buffs'}

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    def write(name, content):
        file = root/name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(content)
        return file
    def cli(*args, code=0):
        p = subprocess.run([sys.executable,'-I','-B','tools/automation.py','demo',*args],
                           cwd=root, text=True, capture_output=True, env=env, timeout=10)
        assert p.returncode==code, (args,p.stdout,p.stderr)
        return p.stdout
    def report(*args, code=0):
        text=cli('report',*args,code=code)
        ref=text.split('Private report · ')[-1].strip()
        assert ref.startswith('private/demo/automation-checks/reports/')
        return json.loads((root / ref).read_text())
    env=dict(HOME=tmp, PATH=os.environ['PATH'], CODEX_HOME=tmp, GIT_CONFIG_NOSYSTEM='1')
    subprocess.run(['git','init','--quiet'],cwd=root,env=env,check=True)
    for file in ['automation.py','release/usage.py','handoffs/files.py','repository/check.py',
                 'engine_registry/registry.py', 'engine_registry/progress.py',
                 'automation_checks/frames.cjs', *('automation_checks/'+p.name for p in
                (ROOT/'tools/automation_checks').glob('*.py'))]:
        target=root/'tools'/file
        target.parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(ROOT/'tools'/file,target)
    # A fixture with a predictable side effect in this throwaway checkout
    # makes false cache hits and unexpected duplicate executions observable.
    name='tests/automation-triage.py'
    ok='from pathlib import Path\nwith Path("count").open("a") as f: f.write("x")\nprint("PASS")\n'
    script=write(name,ok)
    write('game/dirty.js','preexisting')
    write('design/core.md','# Core')
    shutil.copyfile(ROOT / 'tests/engine-registry.py', root / 'tests/engine-registry.py')
    catalog = write('tools/engine_registry/catalog/demo.json', json.dumps([
        dict(id='core', name='Core', group='gameplay', sources=['game/dirty.js','tools/engine_registry/*.py'],
             plans=['design/core.md'], depends=[], capability='Read a fixture', limit='Demo only')
    ]))
    index = root/'design/engines.md'
    remove=write('tests/old.js','old')
    cli('begin','--agent','coordinator')
    cli('note','--agent','owner','--task','4.2','--repeat','repeat','--solution','inspect')
    script.write_text(ok+'# changed')
    remove.unlink()
    write('game/fresh.js','new')
    cli('begin','--agent','owner')
    out=cli('report','--notes-only')
    assert 'inspect' in out and not (root/'count').exists() and not index.exists()
    a=report()
    assert a['engines']['state']=='updated' and 'Core' in index.read_text()
    first = index.read_bytes()
    stamp = index.stat().st_mtime_ns
    assert a['scope']=='batch' and a['ran']==1 and a['selected']==['triage']
    assert set(a['changed'])=={name,'game/fresh.js','tests/old.js'}
    assert a['usage']['owner']['status']=='unavailable'
    assert a['usage']['coordinator']['status']=='unavailable'
    draft=json.loads((root/a['draft']).read_bytes())
    assert draft['auditSha256']==scope.digest(scope.encode(a)+b'\n') and len(draft['decisions'])==1
    repeated = report()
    assert repeated['reused']==1 and (root/'count').read_text()=='x'
    assert repeated['engines']['state']=='current' and 'design/engines.md' not in repeated['uncovered']
    assert index.stat().st_mtime_ns == stamp
    write('game/dirty.js','new revision')
    assert report()['engines']['direct']==['core'] and index.read_bytes()!=first
    write('game/dirty.js','preexisting')
    write('campaign/extra-engine.cjs','new candidate')
    assert report()['engines']['candidates']==['campaign/extra-engine.cjs']
    (root/'campaign/extra-engine.cjs').unlink()
    prior_rows = catalog.read_bytes()
    catalog.write_text('[]')
    assert 'registry' in report(code=75)['incomplete'] and 'extra-engine' in index.read_text()
    catalog.write_bytes(prior_rows)
    # A changed dependency invalidates a successful fixture, even while
    # the fixture itself stays unchanged.
    helper=root/'tools/automation_checks/triage.py'
    helper.write_text(helper.read_text()+'\n# changed\n')
    assert report()['ran']==1
    assert (root/'count').read_text()=='xx'
    marker=root/'private/demo/PAUSE'
    before_hold = index.read_bytes()
    write('game/dirty.js','pending edit')
    marker.touch()
    assert report(code=75)['incomplete']
    assert index.read_bytes()==before_hold
    marker.unlink()
    script.write_text(ok+'raise SystemExit(5)\n')
    for _ in range(2):
        bad=report(code=1)
        assert bad['failed']==1 and bad['checks'][0]['code']==5
        assert index.read_bytes()==before_hold
    assert (root/'count').read_text()=='xxxx'
    script.write_text(ok+'Path("game/fresh.js").write_text("mid-check")\n')
    assert 'changed during' in report(code=75)['incomplete']
    assert index.read_bytes()==before_hold
    assert report()['ran']==1 and index.read_bytes()!=before_hold
    assert (root/'count').read_text()=='xxxxxx'
    # Corrupt evidence cannot pass a recheck or cause a prior file to be overwritten.
    row=report()['checks'][0]
    prior=root/'private/automation-evidence/success'/(row['key']+'.json')
    prior.write_text('{}')
    assert report()['ran']==1 and prior.read_text()=='{}'
    assert len(list((root/'private/demo/automation-checks/reports').glob('*.json')))>=8
    # An immediate Depends column and a changed schedule should be recognized
    # without any manual dimensions or filename-based guess.
    script.write_text(ok+'# reviewed\n')
    plan=write('design/production/demo.md','''N = 2, M = 1.
| ID | Depends | Specific | Measurable | Achievable | Relevant | Time-bound | Status |
| 1 | — | sample | output | tools | reason | now | complete |
| 2 | 1 | sample | output | tools | reason | then | complete |

| ID | Depends | Integration | Status |
| root | 1,2 | pass | complete |
''')
    assert report()['checks'][-1]['detail']=={'nodes':3}
    plan.write_text(plan.read_text().replace('1,2','1'))
    assert report(code=1)['checks'][-1]['state']=='failed'
    plan.unlink()
    # Verify a declarative handoff, preserve protected path review, and
    # detect drift without running arbitrary scripts from the handoff.
    bundle='private/peer'
    target='game/build.cjs'
    for prefix in ('',bundle+'/base/'):
        write(prefix+target,'old\n')
    write(bundle+'/staged/'+target,'new\n')
    p=subprocess.run([sys.executable,'-I','-B','tools/automation_checks/stage.py','pack',
                      bundle,'--file',target],cwd=root,env=env,capture_output=True)
    assert p.returncode==3, (p.stdout,p.stderr)
    write(bundle+'/script.py','raise SystemExit(7)')
    for suffix in ('before','after'):
        sample=dict(ordinal=1,width=320,combat=False,kind='walk',digest=suffix[0]*64)
        write(bundle+'/frames-'+suffix+'.json',json.dumps(dict(schema=1,samples=[sample])))
    attached=report('--include',bundle)
    assert attached['checks'][-2]['detail']['changed']==['1/room/320']
    assert attached['checks'][-1]['detail']['protected']=={target:'policy or release controls'}
    write(target,'drift\n')
    assert report('--include',bundle,code=1)['checks'][-1]['state']=='failed'
    # A fresh capture changes evidence selection even with identical code.
    assert run.gear_inputs(root)=={}
    image=write('private/recent-automation/gear/runs/full-123/gear.png','view1')
    original=run.gear_inputs(root)
    image.write_text('view2')
    assert run.gear_inputs(root)!=original
    assert not any(p.startswith('private/') for p in scope.snapshot(root))
print('PASS automatic report, dirty checkout, additions, deletion, reuse, changed dependency, interruption, failure and drift')
