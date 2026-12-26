"""ANDND source handoff. Local by default. No release or credential administration."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from repository import candidate as c, journal as j, submission as sub, transfer as tr, destination
from handoffs.store import require, digest


def pairs(entries):
    result={}
    for item in entries:
        k,sep,v=item.partition('=')
        require(k and sep and v and k not in result,'Use unique NAME=private/... inputs')
        result[k]=v
    return result


def propose(root,folder,args):
    checks=pairs(args.check)
    deps=pairs(args.dependency)
    require(c.GENERATED not in checks,'Use --derive-index for generated evidence')
    j.active(root,args.batch)
    record=j.proposal(root,args.task,args.revision,args.owner,args.outcome,args.file,args.input,
                      checks,deps,provides=args.provides,consumes=args.consumes,coupled=args.coupled)
    if args.derive_index:
        with tempfile.TemporaryDirectory() as tmp:
            repo=Path(tmp)/'preview'
            c.start(repo,root,record['base'])
            _,paths=c.assemble(root,repo,record['base'],[record])
            page=c.index_output(repo,paths)
            if page:
                pin=c.scope.digest(page)
                dest=c.local(root,'repository/index-'+pin+'.md')
                if not dest.exists():
                    with dest.open('xb') as f:
                        f.write(page)
                require(c.scope.digest(dest.read_bytes())==pin,'Unexpected generated page')
                record['checks'][c.GENERATED]=pin
                checks[c.GENERATED]=dest.relative_to(root).as_posix()
    pin=sub.pin(record)
    unit=c.local(root,'repository/reviews/'+pin)
    unit.mkdir(mode=0o700,parents=True,exist_ok=True)
    ticket=unit/'request.json'
    doc=dict(batch=args.batch,request=record,checks=checks,dependencies=deps,reviewer=args.reviewer)
    if ticket.exists():
        require(c.scope.load(ticket)==doc,'Existing request differs')
    else:
        c.scope.store(ticket,doc)
    return dict(status='awaiting review',request=ticket.relative_to(root).as_posix(),pin=pin)


def accept(root,folder,args):
    """Record a decision already made by the assigned reviewer, never infer one."""
    ticket=j.load(root,args.request)
    record=ticket['request']
    pin=sub.pin(record)
    require(pin==args.pin and ticket['reviewer']==args.reviewer,'Reviewer or request mismatch')
    unit=c.local(root,'repository/reviews/'+pin)
    require(root/args.request==unit/'request.json','Unexpected review path')
    j.active(root,ticket['batch'])
    record['decision']=dict(by=args.reviewer,pin=pin,accepted=True)
    sub.direct(root,record,reviewer=args.reviewer)
    path=unit/'decision.json'
    require(not (unit/'revoked').exists(),'Decision revoked')
    if path.exists():
        require(c.scope.load(path)==record,'Conflicting existing decision')
    else:
        c.scope.store(path,record)
    ref=dict(decision=path.relative_to(root).as_posix(),checks=ticket['checks'],
             dependencies=ticket['dependencies'],reviewer=args.reviewer)
    j.read(root,ref)
    return descriptor(root,ticket['batch'],[ref])


def descriptor(root,batch,sources):
    doc=dict(v=1,batch=batch,sources=sources)
    owner=c.local(root,'repository/inbox')
    owner.mkdir(mode=0o700,exist_ok=True)
    file=owner/(digest(doc)+'.json')
    if not file.exists():
        c.scope.store(file,doc)
    require(c.scope.load(file)==doc,'Changed handoff descriptor')
    return dict(status='local acceptance',descriptor=file.relative_to(root).as_posix())


def summary(job):
    return {k:job[k] for k in ('operation','state','tasks','base','tip','tree','attempts','retrieval','aligned')
            if k in job}


def shadow(root,folder,operation):
    """Rehearse an approved change with a throwaway local receiver and no real intent."""
    from repository.test_transfer import Local
    d,job=j.job_at(root,operation)
    require(job['state']=='ready','Rehearsal needs a ready local candidate')
    j.checked(root,job,d)
    before=c.git(root,'ls-files','--stage','-z')
    with tempfile.TemporaryDirectory() as tmp:
        work=Path(tmp).resolve()
        repo,remote=work/'repo',work/'receiver'
        c.start(repo,d/'repo',job['tip'])
        c.git(repo,'checkout-index','--all','--index')
        remote.mkdir()
        c.git(remote,'init','-q','--bare','--template=','--initial-branch=main')
        c.git(repo,'push',remote.as_uri(),job['base']+':'+destination.MAIN)
        peer=Local(repo,remote)
        tr.advance(root,work,job,peer)
        require(job['state']=='verified' and peer.sends==1 and job['retrieval']['tree']==job['tree'],
                'Incomplete shadow transfer')
        require(j.job_at(root,operation)[1]['state']=='ready' and
                before==c.git(root,'ls-files','--stage','-z'),'Rehearsal changed authoritative state')
        proof=dict(shadow=True,status='retrieved',operation=operation,tree=job['tree'],
                   paths=job['impact']['paths'],indexUnchanged=True,localSends=peer.sends)
        c.atomic(d/'rehearsal.json',proof)
        return proof


def cli():
    ap=argparse.ArgumentParser(description=__doc__)
    actions=ap.add_subparsers(dest='action',required=True)
    q=actions.add_parser('propose')
    for key in ['batch','task','revision','owner','reviewer','outcome']:
        q.add_argument('--'+key,required=True)
    for key in ['file','input','check','dependency','provides','consumes','coupled']:
        q.add_argument('--'+key,action='append',default=[],required=key in ('file','check'))
    q.add_argument('--derive-index',action='store_true')
    q=actions.add_parser('accept')
    q.add_argument('request')
    q.add_argument('--reviewer',required=True)
    q.add_argument('--pin',required=True)
    q=actions.add_parser('ledger')
    for k in ('batch','task','base'):
        q.add_argument('--'+k,required=True)
    q=actions.add_parser('prepare')
    q.add_argument('descriptor')
    q=actions.add_parser('integrate',help='One authorized handoff, live only with --send')
    q.add_argument('descriptor')
    q.add_argument('--send',action='store_true')
    for action in ('show','shadow','send','reconcile','align'):
        q=actions.add_parser(action)
        q.add_argument('operation')
    for action in ('enable','disable','status'):
        actions.add_parser(action)
    return ap


def dispatch(root,args):
    with c.writer(root) as folder:
        action=args.action
        if action=='propose':
            return propose(root,folder,args)
        if action=='accept':
            return accept(root,folder,args)
        if action=='ledger':
            src=dict(task=args.task,base=args.base)
            j.active(root,args.batch)
            j.read(root,src)
            return descriptor(root,args.batch,[src])
        if action in ('prepare','integrate'):
            d,job=j.prepare(root,folder,args.descriptor)
            if action=='integrate' and args.send:
                tr.advance(root,d,job)
                if job['state']=='verified' and not job.get('aligned'):
                    tr.align(root,d,job)
            return summary(job)
        if action=='shadow':
            return shadow(root,folder,args.operation)
        if action in ('enable','disable','status'):
            file=c.local(root,'repository/enabled.json')
            if action!='status':
                if action=='enable':
                    rehearsals=list((folder/'jobs').glob('*/rehearsal.json'))
                    require(rehearsals,'Rehearsal required')
                    pilot=max(rehearsals,key=lambda p:p.stat().st_mtime_ns)
                    proof=c.scope.load(pilot)
                    _,job=j.job_at(root,pilot.parent.name)
                    require(proof==dict(shadow=True,status='retrieved',operation=job['operation'],
                                       tree=job['tree'],paths=job['impact']['paths'],
                                       indexUnchanged=True,localSends=1),'Rehearsal proof mismatch')
                    j.active(root,'repository')
                c.atomic(file,dict(v=1,repository=destination.ID,ref=destination.MAIN,
                                   owner=destination.OWNER,enabled=action=='enable'))
            return dict(enabled=file.is_file() and c.scope.load(file).get('enabled') is True,
                        jobs=[summary(c.scope.load(p)) for p in sorted((folder/'jobs').glob('*/receipt.json'))])
        d,job=j.job_at(root,args.operation)
        if action=='align':
            tr.align(root,d,job)
        elif action in ('send','reconcile'):
            if action=='reconcile':
                require(job['state'] in ('intent','verified'),'No uncertain transfer')
            tr.advance(root,d,job,reconcile=action=='reconcile')
        return summary(job)


if __name__=='__main__':
    os.umask(0o077)
    args=cli().parse_args()
    try:
        print(json.dumps(dispatch(Path.cwd().resolve(),args),sort_keys=True))
    except (ValueError,KeyError,TypeError,IndexError,subprocess.SubprocessError,OSError) as exc:
        reason=str(exc) if type(exc) in (ValueError,destination.Hold) else type(exc).__name__
        sys.exit('Held · '+reason)
