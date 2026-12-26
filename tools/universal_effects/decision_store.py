"""Check atomic decision writes on disposable copies of independently verified outputs."""
from hashlib import sha256
import json
from pathlib import Path
import sqlite3
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BASE = ROOT/'evidence/production/universal-effects/r1'
SUITE = BASE/'suites/continuity'
TASK = BASE/'7.2'


def need(ok):
    if not ok:
        raise ValueError("Unverified checkpoint")


def read(path):
    need(path.is_relative_to(ROOT) and path.resolve(strict=True)==path and path.stat().st_nlink==1)
    return path.read_bytes()


def pin(path):
    return sha256(read(path)).hexdigest()


def get(path):
    return json.loads(read(path))


def encoded(obj):
    return json.dumps(obj,sort_keys=True,separators=(',',':'))


def snapshot(db):
    return dict(db.execute('SELECT name, body FROM data ORDER BY name'))


def probe(path, before, paid, cut):
    need(before['status']=='unpaid' and before['outbox'] is None and paid['status']=='append')
    need(before['stored']['request']==paid['stored']['request'] and
         before['head']['digest']==paid['expected'] and before['head']==paid['stored']['base'])
    origin = encoded(before)
    receipt = paid['stored']['receipt']
    command = receipt['command']
    initial = {'original':origin,'active':before['head']['digest']}
    switched = dict(initial, active=paid['head']['digest'], checkpoint=encoded(paid),
                    receipt=encoded(receipt), pending=encoded(paid['outbox']))
    need(receipt['before']==initial['active'] and receipt['after']==switched['active'] and
         command==paid['outbox']['command'] and command in paid['spent'])
    db = sqlite3.connect(path,isolation_level=None)
    try:
        db.execute('CREATE TABLE data(name TEXT PRIMARY KEY,body TEXT NOT NULL)')
        db.executemany('INSERT INTO data VALUES(?,?)',initial.items())
        db.execute('BEGIN IMMEDIATE')
        updates = [('INSERT INTO data VALUES(?,?)',(k, switched[k])) for k in
                   ('checkpoint','receipt','pending')]
        updates += [("UPDATE data SET body=? WHERE name='active' AND body=?",
                    (switched['active'],initial['active'])),('COMMIT',())]
        for i,(statement,args) in enumerate(updates):
            if i==cut:
                break
            change = db.execute(statement,args)
            if i==3:
                need(change.rowcount==1)
    finally:
        db.close()
    # No implicit commit. A new reader must find precisely one complete generation.
    db = sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)
    try:
        seen=snapshot(db)
        committed=cut==len(updates)
        need(seen==(switched if committed else initial))
        return 'paid' if committed else 'unpaid'
    finally:
        db.close()


def run():
    need(sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode and len(sys.argv)==1)
    home = ROOT/'private/universal-effects-night'
    need(not any((home/n).exists() for n in ('PAUSE','RESERVE')))
    cases=SUITE/'journal.json'
    decision=get(TASK/'store-review.json')
    source=pin(Path(__file__))
    need(decision['reviewer']=='chat4' and decision['author']=='chat1' and decision['accepted'] is True
         and decision['source']==source and decision['cases']==pin(cases))
    approval=get(SUITE/'review.json')
    result=get(SUITE/'checked.json')
    need(approval['reviewer']=='chat4' and approval['author']=='chat1' and approval['accepted'] is True
         and approval['proposal']==pin(SUITE/'proposal.json')==result['proposal']
         and get(SUITE/'proposal.json')['pins'][str(cases.relative_to(ROOT))]==pin(cases)
         and result['review']==pin(SUITE/'review.json')==read(HERE/'reviews/continuity.pin').decode().strip()
         and result['gameplay'] is False and result['failed']==0)
    valid={r['name'] for r in result['outcomes'] if r['ok'] is True and r['unit']=='journal'}
    data={r['name']:r.get('expect') for r in get(cases) if r['name'] in valid}
    results={}
    with tempfile.TemporaryDirectory(prefix='ue-decision-',dir='/tmp') as folder:
        for label,n in [('caster',0),('companion',2)]:
            old=data[f'checkpoint {n+1}']
            paid=data[f'checkpoint {n}']
            need(old['stored']['quote']==data[f'cold reload {n+1}']['quote'] and
                 data[f'cold reload {n}']==dict(status='replay',receipt=paid['stored']['receipt'],state=paid['state']))
            subject=paid['state']['pools'][0]['effect']['subject']
            need((subject==paid['stored']['actor'])==(label=='caster'))
            results[label]=[probe(Path(folder)/f'{label}-{cut}.sqlite',old,paid,cut) for cut in range(6)]
    return dict(source=source,comparison=pin(SUITE/'checked.json'),gameplay=False,reopened=results)


if __name__=='__main__':
    print(json.dumps(run(),sort_keys=True))
