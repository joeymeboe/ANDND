"""One accepted submission per durable local Git candidate, including coupled tasks."""
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import time
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from repository import candidate as c, submission as sub
from handoffs.store import require, digest

EMAIL='359187408+joeymeboe@users.noreply.github.com'
MARKERS=('PAUSE','STOP','DRAIN','RESERVE','CANCEL','DISABLED')


def active(root,batch):
    require(re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_-]*',batch),'Invalid batch')
    for name in (batch,'repository'):
        folder=c.local(root,name)
        require(not any(os.path.lexists(folder/key) for key in MARKERS),'Workflow held')


def artifact(root,name):
    require(isinstance(name,str) and name.startswith('private/') and
            not set(Path(name).parts).intersection({'credentials','players','saves','accounts','secrets'}),
            'Expected private review evidence')
    path=c.local(root,name[8:])
    require(path.is_file(),'Approval or evidence unavailable')
    return path


def load(root,name):
    def unique(pairs):
        require(len(dict(pairs))==len(pairs),'Duplicate receipt field')
        return dict(pairs)
    return json.loads(artifact(root,name).read_bytes(),object_pairs_hook=unique)


def evidence(root,locations):
    return {k:sha256(artifact(root,p).read_bytes()).hexdigest() for k,p in locations.items()}


def read(root,source):
    """Only operator-designated inputs. No commands or destinations from evidence."""
    if set(source)=={'task','base'}:
        return sub.handoff(root,source['task'],source['base'])
    require(set(source)=={'decision','reviewer','checks','dependencies'},'Unexpected receipt descriptor')
    record=load(root,source['decision'])
    require(not os.path.lexists(artifact(root,source['decision']).parent/'revoked'),
            'Decision revoked')
    require(record['checks']==evidence(root,source['checks']),'Evidence changed')
    require(record['dependencies']==evidence(root,source['dependencies']),'Dependency pin changed')
    for key,path in source['dependencies'].items():
        prior=load(root,path)
        require(prior.get('state')=='verified' and key in prior['tasks'],'Unverified dependency')
    return sub.direct(root,record,reviewer=source['reviewer'])


def proposal(root,task,revision,owner,summary,files,inputs,checks,dependencies,**extra):
    base=c.oid(root,'rev-parse','HEAD')
    return dict(task=task,revision=revision,owner=owner,outcome=summary,base=base,
                checks=evidence(root,checks),dependencies=evidence(root,dependencies),
                **sub.manifest(root,base,files,inputs),**extra)


def incoming(root,doc):
    require(set(doc)=={'v','batch','sources'} and doc['v']==1 and doc['sources'],'Expected v1 handoff')
    active(root,doc['batch'])
    return sub.candidates([read(root,s) for s in doc['sources']])


def source(root,job):
    doc=load(root,job['descriptor'])
    require(digest(doc)==job['descriptorHash'],'Submission changed or withdrawn')
    groups=incoming(root,doc)
    require(len(groups)==1 and [r['id'] for r in groups[0]]==job['ids'],'Renew approval for changed work')
    return groups[0]


def commit(repo,tree,parent,tasks,when):
    env=sub._git_env()
    for role in ('AUTHOR','COMMITTER'):
        prefix='GIT_'+role+'_'
        env.update({prefix+'NAME':'joeymeboe',prefix+'EMAIL':EMAIL,
                    prefix+'DATE':str(int(when))+' -0000'})
    # Only a short public purpose and safe qualified task IDs. Never include a ledger token.
    labels=[r['task'] for r in tasks]
    title=tasks[0]['outcome'].strip().splitlines()[0]
    if len(title)>100 or not re.fullmatch(r"[A-Za-z0-9 .,'()_/-]+",title) or any(
            x in title.lower() for x in ('private/','secret','password','token','@')):
        title='Integrate reviewed ANDND changes'
    message=title+'\n\nTasks: '+', '.join(labels)+'\n'
    return c.oid(repo,'commit-tree',tree,'-p',parent,data=message.encode(),env=env)


def task_dir(root,operation):
    return c.local(root,'repository/jobs/'+sub._sha(operation))


def job_at(root,operation):
    d=task_dir(root,operation)
    job=c.scope.load(d/'receipt.json')
    require(job['operation']==operation and operation==digest([job['ids'],job['base']]),
            'Mismatched operation')
    return d,job


def save(d,job,**changes):
    job.update(changes)
    c.atomic(d/'receipt.json',job)


def checked(root,job,d):
    group=source(root,job)
    repo=d/'repo'
    require(repo.resolve()==repo and repo.is_dir(),'Unavailable local candidate')
    actual=c.oid(repo,'rev-parse',job['tip']+'^{tree}')
    require(job['tree']==actual and c.oid(repo,'rev-parse',job['tip']+'^')==job['base'],
            'Candidate history does not match receipt')
    require(c.changes(repo,job['base'],actual)==job['impact']['paths'],'Unreviewed path')
    # Verify from Git objects again. A commit cannot be substituted by changing only its receipt.
    expected={f['path']:(f['after'],f['mode']) for r in group for f in r['files']}
    for r in group:
        if c.GENERATED in r['checks']:
            expected[c.registry.OUTPUT]=(r['checks'][c.GENERATED],'100644')
    require(sorted(expected)==job['impact']['paths'] and sub._original(repo,job['tip'],list(expected))==expected,
            'Committed bytes or modes no longer match approval')
    require(commit(repo,actual,job['base'],group,job['created'])==job['tip'],'Commit metadata drift')
    c.require_clean(repo,actual)
    files,selected,impact=c.inspect(repo,job['impact']['paths'])
    require(all(job['impact'].get(k)==v for k,v in impact.items()),'Changed verification scope')
    rows=job['impact']['checks']
    keys={row['name']:row['key'] for row in rows}
    require(len(rows)==len(keys)==len(selected) and
            all(row['state'] in ('passed','reused') and sub._sha(row['output']) for row in rows),
            'Incomplete, failed or duplicate checks')
    now={item.name:c.run.check_key(item,files,c.run.gear_inputs(repo) if item.name=='gear' else None,
                                   repo) for item in selected}
    require(now==keys,'Check inputs or environment changed. Renew evidence')
    return group


def prepare(root,folder,descriptor):
    """Caller holds the single writer lock. Repeat the original ID after a lost reply."""
    doc=load(root,descriptor)
    groups=incoming(root,doc)
    require(len(groups)==1,'Use separate operations for independent changes')
    group=groups[0]
    ids=[r['id'] for r in group]
    base=c.oid(root,'rev-parse','HEAD')
    op=digest([ids,base])
    d=task_dir(root,op)
    for p in sorted((folder/'jobs').glob('*/receipt.json')):
        prior=c.scope.load(p)
        if set(ids).intersection(prior['ids']):
            require(prior['ids']==ids,'Already queued in a different group')
            if prior['state']=='verified':
                return p.parent,prior
            if prior['operation']!=op:
                require(prior['state'] in ('building','ready','stale'),'Reconcile previous intent first')
                save(p.parent,prior,state='stale')
    if (d/'receipt.json').exists():
        _,job=job_at(root,op)
        require(job['descriptorHash']==digest(doc),'Changed submission descriptor')
        if job['state']!='building':
            return d,job
    else:
        d.mkdir(mode=0o700,parents=True,exist_ok=True)
        job=dict(v=1,operation=op,base=base,tasks=[r['task'] for r in group],ids=ids,
                 descriptor=descriptor,descriptorHash=digest(doc),created=int(time.time()),state='building')
        save(d,job)
    from repository import outgoing
    with tempfile.TemporaryDirectory(dir=d) as tmp:
        repo=Path(tmp)/'work'
        c.start(repo,root,base)
        tree,paths=c.assemble(root,repo,base,group)
        tree,paths=c.include_generated(repo,tree,paths,group)
        tip=commit(repo,tree,base,group,job['created'])
        scan=outgoing.audit(repo,base,tip)
        require(scan['tree']==tree,'Scanner saw different contents')
        impact=c.check(repo,tree,paths,root/'private/automation-evidence/success',d)
        require(source(root,job)==group and c.oid(root,'rev-parse','HEAD')==base,
                'Changed authority or base while verifying')
        c.git(repo,'update-ref','refs/heads/main',tip,base)
        if (d/'repo').exists():
            require(not (d/'repo').is_symlink(),'Unexpected candidate location')
            (d/'repo').rename(d/('interrupted-'+str(time.time_ns())))
        repo.rename(d/'repo')
        save(d,job,tree=tree,tip=tip,scan=scan,impact=impact,state='ready',
             generated=any(c.GENERATED in r['checks'] for r in group))
    return d,job
