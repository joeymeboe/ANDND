"""Local GM interface. Every command except status and verify can return private data."""
import argparse
from contextlib import closing
import json
from pathlib import Path
import sys

from .local import Local, decode
from .session import commit, require, roll
from .store import Journal


def parser():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--root',type=Path,help='Private campaign folder if several are active')
    sub = p.add_subparsers(dest='op',required=True)
    for op in ('status','verify','state','recover'):
        sub.add_parser(op)
    for op in ('resume','find'):
        q = sub.add_parser(op)
        if op=='find':
            q.add_argument('text')
            q.add_argument('--history',action='store_true')
        else:
            q.add_argument('--focus',action='append',default=[])
        q.add_argument('--viewer',default='gm')
        q.add_argument('--limit',type=int,default=12)
    sub.add_parser('turn').add_argument('seq',type=int)
    sub.add_parser('backup').add_argument('name')
    sub.add_parser('compare',help='Compare a sent message pair supplied as JSON on stdin').add_argument('seq',type=int)
    sub.add_parser('commit',help='Read one complete play event as JSON on stdin').add_argument('--head',type=int,required=True)
    q = sub.add_parser('roll',help='Commit a roll before returning its value')
    q.add_argument('--head',type=int,required=True)
    q.add_argument('request')
    q.add_argument('reason')
    q.add_argument('--count',type=int,default=1)
    q.add_argument('--sides',type=int,default=20)
    q.add_argument('--modifier',type=int,default=0)
    return p


def perform(args):
    db = Local(args.root)
    op = args.op
    if op=='recover':
        # Never replace a damaged file. Preserve it separately first.
        with db.locked():
            require(not db.db.exists(), 'Refuse to overwrite an existing save')
            before = db.load(db.mirror)
            with closing(Journal(db.mirror,db.binding)) as copy:
                copy.backup(db.db)
            require(db.load(db.db).events==before.events, 'Recovered copy differs')
    action = None
    if op=='commit':
        data = decode(sys.stdin.read())
        require(isinstance(data,dict), 'Expected one JSON object')
        def action(journal):
            return commit(journal,data,args.head)
    elif op=='roll':
        def action(journal):
            return roll(journal,args.head,args.request,args.reason,args.count,args.sides,args.modifier)
    story, saved = db.operate(action,rebuild_views=op in ('resume','recover','verify'),
                              snapshot=args.name if op=='backup' else None)
    status = dict(verified=True,head=story.head,turns=sum(e['kind'] in ('opening','turn') for e in story.events),
                  pendingRolls=len(story.unresolved))
    if op=='verify':
        require(db.load(db.mirror).events==story.events,'Backup differs')
    if op=='resume':
        return story.packet(args.viewer,args.focus,args.limit)
    if op=='find':
        return story.search(args.text,args.viewer,args.limit,args.history)
    if op=='state':
        return story.state
    if op in ('turn','compare'):
        item = next((e for e in story.events if e['seq']==args.seq),None)
        require(item is not None,'No such turn')
        if op=='turn':
            return item
        fields = decode(sys.stdin.read())
        require(fields=={k:item[k] for k in ('inputs','narration')},'Transcript mismatch')
        status.update(matched=args.seq)
    if saved:
        status.update(receipt=saved['seq'])
        if op=='roll':
            status.update(draw=saved['draws'][0])
    return status


def main():
    args = parser().parse_args()
    try:
        print(json.dumps(perform(args),ensure_ascii=False,indent=2,allow_nan=False))
    except (ValueError,TypeError,KeyError,OSError,RecursionError) as exc:
        # Keep payloads, private paths and IDs off the public error path.
        detail = str(exc) if isinstance(exc, ValueError) and not isinstance(exc, json.JSONDecodeError) else type(exc).__name__
        print('Memory command stopped. '+detail+'. Check status before retrying the same request.',file=sys.stderr)
        return 1
    return 0


if __name__=='__main__':
    raise SystemExit(main())
