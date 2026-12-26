#!/usr/bin/env python3
"""One disposable work queue and the project hook command. No Codex run, model or user hooks."""
import concurrent.futures
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
from unittest.mock import patch

PROJECT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT / 'tools'))
from handoffs import store, queue
from stop_hook import config, main, policy, sources, session


def cli(root, *args):
    return main.operate(root, main.parse(list(args)))


def event(root, kind, turn='one', child='', sid='writer', active=False):
    raw = dict(hook_event_name=kind, cwd=str(root), session_id=sid, turn_id=turn,
               permission_mode='default', stop_hook_active=active, prompt='never-store-me',
               last_assistant_message='never-store-me')
    if child:
        raw['agent_id'] = child
    return raw


def start(root, **kw):
    name = 'SubagentStart' if 'child' in kw else 'UserPromptSubmit'
    result = session.handle(root, event(root, name, **kw))
    return result['hookSpecificOutput']['additionalContext'].split()[3].rstrip('.')


def bind(root, key, *args):
    return cli(root, 'bind', key, '--agent', 'writer', '--batch', 'example',
               '--role', 'writer', *args)


def fixture(root):
    home = store.location(root, True)
    db = store.open_database(home/'ledger.db', True)
    store.initialize(db, root, 'lead')
    q = queue.Queue(db, root, 'writer')
    for key, who in [('owned','writer'), ('foreign','other'), ('pending','writer'),
                     ('old','writer'), ('expired','writer'), ('earlier/plan/3','other')]:
        t = queue.create(dict(key=key, version='v1', status='planned'))
        t.update(state='claimed', generation=1, roles=['worker'], adopted='v1',
                 lease=dict(actor=who, until=time.time() + (-1 if key=='expired' else 120)))
        q.save(t)
    db.execute("INSERT INTO effects VALUES('pending','effect','example','unknown','')")
    db.close()
    (root / 'design').mkdir()
    (root/'design'/'plan.md').write_text(
        '| ID | Parent | Depth | Needs | Status | Outcome | Evidence |\n'
        '|---|---|---|---|---|---|---|\n'
        '| 1 | root | 1 | — | complete | Base | — |\n'
        '| 2 | root | 1 | — | planned | Work | — |\n'
        '| 3 | root | 1 | — | planned | Reserved | — |\n'
        '| 4 | root | 1 | — | awaiting_verification | Review | — |\n'
        '| root | — | 0 | 1 | planned | Join | — |\n')
    folder = root / 'evidence' / 'production'
    folder.mkdir(parents=True)
    (folder/'one.txt').write_text('observed first output')
    (root/'private'/'example').mkdir()
    session.folder(root)


def mixed(root):
    spec = sources.assignment(root, 'writer', 'example', 'writer', plan='design/plan.md', whole=True)
    table = {s.key:s.state for s in sources.snapshot(root, spec)}
    assert table == {'1':'done','2':'ready','3':'held','4':'review','root':'ready'}, table
    grant = sources.assignment(root, 'writer','example','writer',
                               claims=('foreign','pending','old','expired','owned'))
    with store.open_database(store.location(root)/'ledger.db') as db:
        q = queue.Queue(db, root, 'writer')
        old = q.get('old')
        old['generation'] += 1
        q.save(old)
    live = sources.snapshot(root,grant)
    assert [s.state for s in live] == ['transfer','held','transfer','transfer','active']
    assert policy.choose(live,'writer').step.key == 'owned'
    assert policy.choose(live,'reviewer').step is None
    proof = policy.controller_return(['a','b'],{'a':'rev'},authorized=True,state='exhausted')
    assert proof.step.key == 'b'
    assert policy.controller_return(['a'],{},authorized=True,state='drain').step is None
    assert policy.controller_return(['a'],{},authorized=False,state='exhausted').step is None
    return table


def boundaries(root):
    a = start(root)
    b = start(root, sid='other')
    child = start(root, child='child')
    with patch.dict(os.environ, CODEX_THREAD_ID='other', CODEX_SESSION_ID='other'):
        try:
            bind(root, a, '--jobs','invalid')
        except ValueError:
            pass
        else:
            raise AssertionError('wrong thread')
        bind(root,b,'--jobs','other-task')
    bind(root,a,'--jobs','build:check','adapter:write','sibling:work','--budgeted')
    assert cli(root,'check',a)['decision']=='budget'
    with session.state(root) as db:
        db['turns'][a]['spec']['budget_until'] = time.time()+60
    for name, wanted in [('build:check','adapter:write'),('adapter:write','sibling:work'),
                         ('sibling:work',None)]:
        cli(root,'mark',a,name,'--hold','permission','--owner','lead','--clears','grant')
        assert cli(root,'check',a)['next']==wanted
    bind(root,child,'--jobs','child-task','--pilot')
    assert cli(root,'check',child)['next']=='child-task:work'
    assert session.handle(root, event(root,'SubagentStop', child='unknown')) == {}
    assert session.handle(root,event(root,'Stop',sid='other')) == {}  # observation only
    session.handle(root,event(root,'Interrupt'))
    assert session.handle(root,event(root,'SubagentStop',child='child')) == {}
    a = start(root,turn='prior')
    bind(root,a,'--jobs','stale','--pilot')
    start(root,turn='question')
    assert session.handle(root,event(root,'Stop',turn='prior')) == {}
    assert session.handle(root,event(root,'Stop',turn='question')) == {}
    assert not session.handle(root,dict(event(root,'UserPromptSubmit'),permission_mode='plan'))
    assert not session.handle(root,dict(event(root,'UserPromptSubmit'),cwd=str(root.parent)))
    c = start(root,turn='new')
    bind(root,c,'--jobs','work','--pilot')
    run = root/'private'/'example'
    for flag in ('RESERVE','PAUSE'):
        (run/flag).touch()
        assert cli(root,'check',c)['next'] is None
        (run/flag).unlink()
    original = session.snapshot
    def racing(*args):
        result = original(*args)
        (run/'PAUSE').touch()
        return result
    with patch.object(session,'snapshot',racing):
        assert not session.handle(root,event(root,'Stop',turn='new'))
    (run/'PAUSE').unlink()
    return 'roles, child, cancellation, held build, sibling, budget, stale turn and late hold'


def controller(root):
    # Use the actual controller's manifest and result checks with isolated, inert inputs.
    sys.path.insert(0, str(PROJECT))
    from tools.local_agents import supervisor as sup
    from stop_hook.controller import inspect
    home = root / 'offline' / 'batches' / 'tiny'
    (home/'results').mkdir(parents=True)
    (home/'intent').mkdir()
    jobs = [dict(id='A',kind='room',done=[]), dict(id='B',kind='room',done=['build'])]
    with patch.object(sup.a,'runtime_pin',return_value='test'), \
            patch.object(sup.a,'active_bundle',return_value='test'), \
            patch.object(sup.a.dispatch,'ledger',return_value={'holds':{}}):
        _, source = sup.sources(jobs)
        batch = sup.a.create('tiny',jobs,'2099-01-01T00:00:00-07:00',source())
        approved = sup.seal(batch,home)
        row = dict(batchPin=approved,job='A',kind='report',output=['example'])
        row['revision'] = sup.digest([approved,jobs[0],row['kind'],row['output']])
        (home/'results/A.json').write_text(json.dumps(row))
        (home/'status.json').write_text(json.dumps(dict(
            batch='tiny',state='exhausted',finished=['A'],deferred=[])))
        assert inspect(home,'wrong',sup).code == 'approval'
        assert inspect(home,approved,sup).step.key == 'B'
        (home/'intent/B.json').touch()
        assert inspect(home,approved,sup).code == 'unsettled'
    return 'pinned local result, remaining B, pending effect held'


def copy_hook(root, *extra):
    for name in (*config.FILES, *extra):
        target = root/'tools'/name
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(PROJECT/'tools'/name,target)


def wire(root):
    copy_hook(root)
    cfg = config.stage(root, '{"hooks":{"PostToolUse":[{}]}}')
    assert cfg['hooks']['PostToolUse'] == [{}]
    assert config.stage(root,json.dumps(cfg)) == cfg
    def send(kind, **kw):
        command = cfg['hooks'][kind][0]['hooks'][0]
        packet = event(root,kind,turn='wire',**kw)
        result = subprocess.run(['/bin/sh','-c',command['command']],cwd=root/'tools',
            input=json.dumps(packet),text=True,capture_output=True,check=True,timeout=command['timeout'])
        return json.loads(result.stdout or '{}')
    def token(reply):
        return re.search('[a-f0-9]{24}',reply['hookSpecificOutput']['additionalContext'])[0]
    ref = token(send('UserPromptSubmit'))
    bind(root,ref,'--jobs','build:check','adapter:write','--pilot')
    cli(root,'mark',ref,'build:check','--hold','permission','--owner','lead','--clears','build')
    child = token(send('SubagentStart',child='child'))
    bind(root,child,'--jobs','nested:check','--pilot')
    assert 'nested' in send('SubagentStop',child='child')['reason']
    cli(root,'mark',child,'nested:check','--done','evidence/production/one.txt')
    assert send('SubagentStop',child='child',active=True)=={}
    with concurrent.futures.ThreadPoolExecutor(2) as workers:
        replies = list(workers.map(send,['Stop','Stop']))
    assert sum('decision' in r for r in replies)==1
    assert 'adapter' in next(r['reason'] for r in replies if r)
    assert send('Stop',active=True)=={}  # no progress
    assert send('Stop')=={}  # restarted process, duplicate delivery
    ref = token(send('UserPromptSubmit'))
    bind(root,ref,'--jobs','unit:write','--pilot')
    assert send('Stop')['decision']=='block'
    cli(root,'mark',ref,'unit:write','--done','evidence/production/one.txt')
    assert send('Stop',active=True)=={}
    assert cli(root,'status')['routes']['Stop']['pilot']
    cli(root,'enable','Stop')
    ref = token(send('UserPromptSubmit'))
    bind(root,ref,'--jobs','first:write','second:write')
    assert 'first' in send('Stop')['reason']
    cli(root,'mark',ref,'first:write','--done','evidence/production/one.txt')
    assert 'second' in send('Stop',active=True)['reason']
    assert send('Stop',active=True)=={}
    cli(root,'disable','Stop')
    ref = token(send('UserPromptSubmit'))
    bind(root,ref,'--jobs','unit:write')
    assert send('Stop') == {}
    assert send('SessionEnd') == {}
    assert 'never-store-me' not in (session.folder(root)/'state.json').read_text()
    (root/'tools/stop_hook/policy.py').write_text('raise Exception()')
    assert 'systemMessage' in send('UserPromptSubmit')
    return cli(root,'status')['routes']


def activation(root):
    """Exercise the operator on a fresh installation. Never send live callbacks."""
    copy_hook(root, 'stop_hook/config.py', 'stop_hook/activate.py')
    (root/'.codex').mkdir()
    (root/'.codex'/'hooks.json').write_text(json.dumps(config.config(root)))
    evidence = root/'evidence/production/stop-hook/r1'
    evidence.mkdir(parents=True)
    batch = 'stop-hook-live-r1'
    (root/'private'/batch).mkdir()
    runner = root/'tools/stop_hook/activate.py'

    def install(route, expected):
        result = subprocess.run([sys.executable, '-I', '-B', str(runner), route],
            cwd=root, text=True, capture_output=True, timeout=5)
        code = {'refused':1, 'pending':75}.get(expected,0)
        success = code == 0
        assert result.returncode == code, (route, result.stdout, result.stderr)
        assert json.loads(result.stdout) == dict(route=route, status=expected,
                                                enabled=True if success else None)
        assert cli(root,'status')['routes'][route]['enabled'] is success

    ref = start(root)
    child = start(root,child='nested')
    for route, key, agent, name, extra in (
        ('SubagentStop',child,'rollout','subagent-check.md',dict(child='nested')),
        ('Stop',ref,'chat2','main-check.md',{}),
    ):
        jobs = ['3.3:write'] if extra else []
        cli(root,'bind',key,'--agent',agent,'--batch',batch,'--role',
            'writer' if extra else 'coordinator','--jobs',*jobs,'3.2:check','--pilot')
        if extra:
            cli(root,'mark',key,'3.3:write','--done','tools/stop_hook/activate.py')
        result = session.handle(root,event(root,route,**extra))
        assert result['decision']=='block' and '3.2' in result['reason']
        proof = evidence/name
        proof.write_text('Observed scoped return')
        cli(root,'mark',key,'3.2:check','--done',str(proof.relative_to(root)))
        receipt = evidence/(route+'.json')
        install(route,'pending')  # A mark alone is insufficient without the final callback.
        assert session.handle(root,event(root,route,active=True,**extra)) == {}
        proof.write_text('Changed since delivery')
        install(route,'refused')
        assert not receipt.exists()
        proof.write_text('Observed scoped return')
        install(route,'activated')
        install(route,'already-enabled')
        saved = receipt.read_text()
        assert key not in saved and 'never-store-me' not in saved
        cli(root,'disable',route)
        install(route,'refused')
        cli(root,'enable',route)
        # Reuse an identical stop packet and ready assignment for the rollback check.
        def ordinary():
            current = start(root,**extra)
            bind(root,current,'--jobs','3.2:check')
            return session.handle(root,event(root,route,**extra))
        assert ordinary()['decision']=='block'
        cli(root,'disable',route)
        assert receipt.read_text()==saved and ordinary()=={}
        cli(root,'enable',route)
        assert ordinary()['decision']=='block'
    return 'both routes require finished pilots, stale evidence refused, disable and restore passed'


if __name__ == '__main__':
    selected = set(sys.argv[1:] or ['mixed','boundaries','wire','controller','activation'])
    for check in (mixed, boundaries, wire, controller, activation):
        if check.__name__ not in selected:
            continue
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ,
                CODEX_THREAD_ID='writer',CODEX_SESSION_ID='writer'):
            root = Path(tmp).resolve()
            fixture(root)
            print(check.__name__, json.dumps(check(root)),flush=True)
