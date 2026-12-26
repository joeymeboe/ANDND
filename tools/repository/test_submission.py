"""One local, synthetic branch-2 handoff. No transport or live ledger."""
from hashlib import sha256
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parent))
import submission as sub
import handoff


def run(parent):
    root, copy = parent/'origin', parent/'scratch'
    root.mkdir()
    task, target, read = 'demo/1', 'tools/sample.py', 'README.md'
    decision = {}

    def refuses(label, fn, *args, **kwargs):
        try:
            fn(*args, **kwargs)
        except ValueError:
            decision[label] = 'refused'
        else:
            raise AssertionError(label)

    def cli(name, op, *args):
        parsed = handoff.parser().parse_args(['--root',str(root),'--agent',name,'--op',op,
                                              *map(str,args)])
        return handoff.run(parsed)

    def write(path, data):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def workspace(pick, person, **opts):
        return sub.workspace(root, task, base, owner=person, claim=pick['claim'],
                             head=pick['head'], **opts)

    def lease(pick):
        return '--head',pick['head'],'--claim',pick['claim']

    schedule = root/'design/production/demo.md'
    source = '''| ID | Parent | Depth | Outcome | Needs | Status | Evidence |
|---|---|---|---|---|---|---|
| 1 | root | 1 | Restore part | — | planned | — |
| root | — | 0 | Assembly | 1 | planned | — |
'''.encode()
    write(schedule, source)
    original, replacement = b'# draft\n', b'# ready\n'
    write(root/target, original)
    write(root/read, b'Specification\n')
    write(root/'old.md', b'Precise scope\n')
    write(root/'AGENTS.md',b'Keep protections.\n')
    sub._git(root,'init','--quiet','--template=')
    sub._git(root,'add','README.md','AGENTS.md','old.md','tools/sample.py','design/production/demo.md')
    sub._git(root,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid',
             'commit','-qm','Disposable baseline')
    base = sub._git(root,'rev-parse','HEAD').decode().strip()
    write(root/'unrelated.md', b'Another unsubmitted edit')
    cli('lead','init','init')
    cli('lead','start','sync')
    version = cli('lead','check','status',task)['source']['version']
    cli('lead','adopt','adopt',task,'--version',version,'--reason','Synthetic scope',
        '--write',target,'--input',read,'--resource','sample-api','--next','Implement')
    local = sub.reservation(task,'first',[target],[read],provides=['sample-api'])
    other = sub.reservation('demo/2','helper',['docs.md'],[read])
    assert not sub.conflicts(local,other)
    issues = sub.conflicts(local,dict(other,write=['tools/'],consumes=['sample-api']))
    assert {c['kind'] for c in issues}=={'write','provides'}
    assert all(c['owner']=='first' and c['consumer']=='helper' for c in issues)
    pick = cli('first','pick','claim',task,'--head',0)
    narrow = workspace(pick,'first')
    broad = workspace(pick,'first',whole=True,destination=copy)
    assert narrow['kind']=='stage' and broad==dict(narrow,kind='whole')
    assert not (copy/'private').exists() and not (copy/'unrelated.md').exists()
    assert not (copy/'.codex').exists() and not sub._git(copy, 'remote')
    write(copy/target, replacement)
    write(copy/read, b'Unassigned')
    refuses('out-of-scope',sub.handback,root,broad,claim=pick['claim'],destination=copy)
    assert (copy/target).read_bytes()==replacement
    write(copy/read, (root/read).read_bytes())
    patch = sub.handback(root,broad,claim=pick['claim'],destination=copy)
    assert patch['files'][0]['after']==sha256(replacement).hexdigest()
    write(Path(pick['stage'])/target,(copy/target).read_bytes())
    check = dict(name='bytes',version='1',paths=[target,read],command='compare bytes',
                 environment='fixture',expected='ready',observed='ready',passed=True)
    offered = cli('first','offer','pause','--offer','--to','successor','--check',
                  json.dumps(check),'--next','Check final bytes',*lease(pick))
    assert sub.operation_state(root,task,'first','offer')=='recorded'
    assert sub.operation_state(root,task,'successor','offer')=='unknown'
    refuses('stale generation',workspace,pick,'first')
    refuses('unfinished',sub.handoff,root,task,base)
    pick2 = cli('successor','resume','claim',task,'--head',offered['head'])
    recovered = workspace(pick2,'successor')
    assert recovered['next']=='Check final bytes' and set(recovered['checks'])=={'bytes'}
    assert (Path(pick2['stage'])/target).read_bytes()==replacement
    cli('lead','pause','hold',task,'--reason','Pending input')
    refuses('held recovery',workspace,pick2,'successor')
    cli('lead','clear','release-hold',task,'--reason','Synthetic resolution')
    submission = cli('successor','submit','publish',*lease(pick2),'--next','Review')
    refuses('published before review',sub.handoff,root,task,base)
    cli('lead','accept','review',task,'--head',submission['head'],'--accept','--reason','Checked')
    refuses('before schedule sync',sub.handoff,root,task,base)
    write(schedule,source.replace('planned | —'.encode(),b'complete | Reviewed',1))
    cli('lead','accepted','sync')
    adopted = sub.handoff(root,task,base)
    assert adopted['files']==patch['files'] and adopted['checks']==recovered['checks']
    assert adopted['inputs']=={read:sha256((root/read).read_bytes()).hexdigest()}
    assert sub.revalidate(root,adopted)==adopted
    (root/'old.md').rename(root/'WINDOWS.md')
    write(root/'AGENTS.md',b'Keep protections.\nLink the guide.\n')
    (root/'AGENTS.md').chmod(0o755)
    direct = dict(task='manual/1',revision='r1',owner='editor',base=base,
                  outcome='Preserve controls',dependencies={},checks={'review':sub.digest('demo')},
                  **sub.manifest(root,base,['AGENTS.md','old.md','WINDOWS.md'],[read]))
    direct['decision'] = dict(by='review',accepted=True,pin=sub.pin(direct))
    reviewed = sub.direct(root,direct,reviewer='review')
    assert reviewed==sub.revalidate(root,reviewed,record=direct,reviewer='review')
    change, remove, add = reviewed['files']
    assert (change['before_mode'],change['mode'])==('100644','100755')
    assert remove['after'] is None and add['before'] is None and remove['before']==add['after']
    assert {f['path'] for f in reviewed['files']}=={'AGENTS.md','old.md','WINDOWS.md'}
    refuses('stale digest',sub.direct,root,dict(direct,revision='r2'),reviewer='review')
    refuses('self approval',sub.direct,root,dict(direct,decision=dict(direct['decision'],by='editor')),
            reviewer='editor')
    refuses('revoked review',sub.revalidate,root,reviewed,record=dict(direct,decision=
            dict(direct['decision'],accepted=False)),reviewer='review')
    refuses('no refreshed decision',sub.revalidate,root,reviewed)
    assert sub.candidates([reviewed,adopted,adopted])==[[adopted],[reviewed]]
    assert not sub.candidates([adopted],consumed=[adopted['id']])
    write(root/'AGENTS.md', b'Unreviewed')
    refuses('changed bytes',sub.revalidate,root,reviewed,record=direct,reviewer='review')
    cli('lead','pause2','hold',task,'--reason','Reconcile')
    refuses('hold after approval',sub.revalidate,root,adopted)
    return dict(accepted=[adopted,reviewed],reservations=issues,workspace=[narrow,broad],
                recovery=recovered,decisions=decision,operations=['recorded','unknown'])


def groups(root):
    """Distinct cases for a partial ledger publication and two coupled approvals."""
    root.mkdir()
    task = 'draft/1'

    def cli(name, op, *args):
        return handoff.run(handoff.parser().parse_args(
            ['--root',str(root),'--agent',name,'--op',op,*map(str,args)]))

    sub._git(root,'init','--quiet','--template=')
    sub._git(root,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid',
             'commit','-qm','Empty','--allow-empty')
    base = sub._git(root,'rev-parse','HEAD').decode().strip()
    cli('lead','init','init')
    cli('lead','add','add',task,'--title','Draft','--next','Prepare','--write','notes.md')
    pick = cli('author','pick','claim',task)
    (Path(pick['stage'])/'notes.md').write_text('partial')
    cli('author','submit','publish','--claim',pick['claim'],'--head',pick['head'],
        '--next','Inspect','--partial')
    decision = {}

    def refuses(label,fn,*args,**kwargs):
        try:
            fn(*args,**kwargs)
        except ValueError:
            decision[label] = 'refused'
        else:
            raise AssertionError(label)

    refuses('partial',sub.handoff,root,task,base)
    group = []
    tasks = ['feature/1','feature/2']
    for i,key in enumerate(tasks):
        p = f'module-{i}.md'
        (root/p).write_text(key)
        record = dict(task=key,owner='writer'+str(i),outcome='Coupled update',revision='r1',
                      base=base,checks={'contents':sub.digest(key)},dependencies={},
                      coupled=[tasks[1-i]], **sub.manifest(root,base,[p]))
        record['decision'] = dict(by='review',accepted=True,pin=sub.pin(record))
        group.append(sub.direct(root, record, reviewer='review'))
    assert sub.candidates(group)==[group]
    refuses('missing coupled decision',sub.candidates,group[:1])
    refuses('partially consumed group',sub.candidates,group,consumed=[group[0]['id']])
    # Cannot assign a new direct task ID to bypass the reserved partial publication.
    collision = dict(record, **sub.manifest(root,base,['notes.md']))
    collision['decision'] = dict(by='review',accepted=True,pin=sub.pin(collision))
    refuses('reserved overlap',sub.direct,root,collision,reviewer='review')
    return dict(coupled=[r['id'] for r in group], decisions=decision)


if __name__=='__main__':
    with TemporaryDirectory() as tmp:
        print(json.dumps(dict(run(Path(tmp)), groups=groups(Path(tmp)/'groups')),indent=2))
