#!/usr/bin/env python3
"""Local work pickup, verified handoff and guarded publication for ANDND."""
import argparse
from contextlib import closing
import json
import os
from pathlib import Path
import sqlite3
import sys
import uuid

from handoffs.publish import Ledger
from handoffs.queue import identity, public
from handoffs.store import (digest, exclusive, initialize, location, open_database,
                            require, VERSION)

READS = {'next','report','history','status','resume','inspect','integrity','mine'}


def text_arg(value):
    if not value.strip():
        raise argparse.ArgumentTypeError("Nonempty value required")
    return value


def parser():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[1])
    p.add_argument('--agent',required=True,help='Stable agent ID for this workspace')
    p.add_argument('--op',help='Unique operation ID. Reuse unchanged for a lost response')
    sub=p.add_subparsers(dest='cmd',required=True)
    for name in ('init catalog sync report next mine grant hold release-hold add adopt status '
                 'claim claim-next resume renew checkpoint pause history inspect export recover '
                 'unblock reconcile revoke intent resolve publish finish-publish abort-publish '
                 'review reopen integrity backup restore').split():
        cmd=sub.add_parser(name)
        if name in ('hold','release-hold','add','adopt','status','claim','resume','history',
                    'inspect','export','recover','unblock','reconcile','revoke','resolve',
                    'finish-publish','abort-publish','review','reopen'):
            cmd.add_argument('key')
        if name in ('next','catalog'):
            cmd.add_argument('--limit',type=int,default=20)
            cmd.add_argument('--all',action='store_true')
        if name=='grant':
            cmd.add_argument('who')
        if name in ('add','adopt','grant'):
            cmd.add_argument('--role',action='append',default=[])
        if name=='add':
            cmd.add_argument('--title',type=text_arg,required=True)
            cmd.add_argument('--parent')
            cmd.add_argument('--needs',action='append',default=[])
            cmd.add_argument('--order',type=int,default=0)
            cmd.add_argument('--priority',type=int,default=99)
        if name in ('add','adopt'):
            cmd.add_argument('--reviewer')
            cmd.add_argument('--publisher',type=text_arg,help='Only this role or @agent can merge changes')
            cmd.add_argument('--dual',action='store_true',help='Require explicit versioned pickup')
            for arg in ('write','input','resource','restriction'):
                cmd.add_argument('--'+arg,type=text_arg,action='append',required=arg=='write',default=[])
        if name in ('adopt','claim'):
            cmd.add_argument('--version',required=name=='adopt')
        if name=='claim':
            cmd.add_argument('--ack',help='Current offer ID after reading both handoff notes')
        if name in ('claim','claim-next','resume'):
            cmd.add_argument('--environment')
        if name in ('checkpoint','pause','publish','add','adopt','reconcile'):
            cmd.add_argument('--next',type=text_arg,required=True)
        if name in ('checkpoint','pause','publish'):
            for arg in ('check','done','note'):
                cmd.add_argument('--'+arg,action='append',type=text_arg,default=[])
        if name=='pause':
            actions=cmd.add_mutually_exclusive_group(required=True)
            actions.add_argument('--offer',action='store_true')
            actions.add_argument('--blocked',type=text_arg)
            cmd.add_argument('--to')
            cmd.add_argument('--condition',type=text_arg)
        if name in ('inspect','export','reconcile'):
            cmd.add_argument('--snapshot',type=int,required=name=='reconcile')
        if name=='reconcile':
            cmd.add_argument('--base',required=True)
        if name in ('intent','resolve','reopen'):
            if name=='reopen':
                cmd.add_argument('--name',action='append',default=[])
            else:
                cmd.add_argument('--name',required=True)
        if name=='intent':
            cmd.add_argument('--fingerprint',type=text_arg,required=True)
        if name=='resolve':
            cmd.add_argument('--outcome',choices=('done','failed'),required=True)
        if name=='restore':
            cmd.add_argument('--digest',required=True)
        if name=='publish':
            cmd.add_argument('--partial',action='store_true')
        if name=='review':
            cmd.add_argument('--name',action='append',default=[],help='Invalidate a returned check')
            verdict=cmd.add_mutually_exclusive_group(required=True)
            verdict.add_argument('--accept',action='store_true')
            verdict.add_argument('--return',action='store_true')
        if name in ('checkpoint','renew','pause','publish','intent','resolve'):
            cmd.add_argument('--claim',required=name!='resolve')
        if name in ('checkpoint','renew','pause','publish','intent','resolve','review',
                    'reopen','reconcile','revoke','finish-publish','abort-publish','unblock','claim'):
            cmd.add_argument('--head',type=int,required=name not in ('claim','resolve'))
        if name in ('hold','release-hold','adopt','unblock','reconcile','revoke','resolve',
                    'abort-publish','review','reopen','restore'):
            cmd.add_argument('--reason',type=text_arg,required=True)
    return p


def dispatch(q,a):
    cmd=a.cmd
    if cmd=='init':
        q.admin()
        return {'schema':VERSION,'lead':q.meta['lead']}
    if cmd=='sync':
        result=q.sync()
        q.propagate()
        return result
    if cmd=='integrity':
        q.integrity()
        for key,seq in q.db.execute("SELECT key,seq FROM snapshots"):
            doc=q.read(q.tasks[key],seq)
            for field in ('files','base'):
                q.files.verify(doc[field])
        return dict(schema=VERSION,integrity='ok')
    if cmd=='report':
        return q.report()
    if cmd=='mine':
        return dict(items=[public(t) for t in q.choices() if t.get('lease',{}).get('actor')==q.actor],
                    holds=q.meta['holds'])
    if cmd=='next':
        return q.listing(a)
    if cmd=='grant':
        return q.set_role(a)
    if cmd in ('hold','release-hold'):
        return q.hold(a)
    if cmd in ('add','adopt'):
        return q.adopt(a)
    if cmd in ('claim','claim-next'):
        return q.take(a)
    if cmd=='renew':
        return q.renew(a)
    if cmd in ('checkpoint','pause'):
        return q.checkpoint(a)
    if cmd=='publish':
        return q.publish(a)
    if cmd in ('intent','resolve'):
        return q.effect(a)
    t=q.get(a.key)
    if cmd=='status':
        return {**public(t),'skip':q.unavailable(t),'pending':q.pending_effects(t['key']),
                'hold':q.held(t)}
    if cmd=='history':
        return dict(events=q.history(t['key']))
    if cmd=='resume':
        return q.resume(t,a.environment)
    if cmd in ('inspect','export'):
        return q.inspect(t,a)
    if cmd=='recover':
        return q.recover(t)
    if cmd in ('reconcile','unblock'):
        return q.reconcile(t,a)
    if cmd=='revoke':
        return q.revoke(t,a)
    if cmd in ('finish-publish','abort-publish'):
        return q.close_intent(t,a)
    if cmd=='review':
        return q.review(t,a)
    if cmd=='reopen':
        return q.reopen(t,a)
    raise ValueError('Unknown command')


def run(a):
    root=a.root.resolve(strict=True)
    actor=identity(a.agent)
    if a.cmd=='catalog':
        from handoffs.catalog import scan
        source=scan(root)
        units=source.pop('units')
        return dict(count=len(units),issues=source['issues'],
                    items=units if a.all else units[:a.limit])
    storage=location(root,a.cmd=='init')
    path=storage/'ledger.db'
    with exclusive(storage):
        if a.cmd in ('backup','restore'):
            from handoffs.backup import backup,restore
            return (backup(root,actor) if a.cmd=='backup' else
                    restore(root,actor,a.digest,a.reason))
        if a.cmd=='init' and (not path.exists() or not path.stat().st_size):
            require(not any((storage/name).exists() for name in ('backups','attempts','blobs')),
                    'Previous ledger data is present. Inspect and restore before resuming')
        with closing(open_database(path,a.cmd=='init')) as db:
            if a.cmd=='init' and not db.execute('SELECT 1 FROM sqlite_master').fetchone():
                initialize(db,root,actor)
            if a.cmd in READS:
                return dispatch(Ledger(db,root,actor),a)
            db.execute("BEGIN IMMEDIATE")
            q=Ledger(db,root,actor)
            a.op=identity(a.op or uuid.uuid4().hex)
            packet={**vars(a),'root':str(root)}
            previous=q.begin_request(a.op,digest(packet))
            if previous is not None:
                return previous
            q.operation=a.op
            result=dispatch(q,a)
            result['operation']=a.op
            q.finish_request(a.op,result)
            db.commit()
            return result


def main():
    os.umask(0o077)
    try:
        print(json.dumps(run(parser().parse_args()),sort_keys=True,ensure_ascii=False))
    except (ValueError, OSError, sqlite3.Error, TypeError, KeyError) as exc:
        print(json.dumps(dict(error=str(exc))))
        return 1
    return 0


if __name__=='__main__':
    sys.exit(main())

