"""Offline fault probe. Only the synthetic confirmed 7.1 outputs may enter it."""
from hashlib import sha256
import json
from pathlib import Path
import sqlite3
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BASE = ROOT/'evidence/production/universal-effects/r1'
SUITE = BASE/'suites/preserve'


def need(condition):
    if not condition:
        raise ValueError('Stop before activation')


def text(path):
    need(path.resolve() == path and path.is_file() and path.stat().st_nlink == 1)
    return path.read_bytes()


def pin(path):
    return sha256(text(path)).hexdigest()


def get(path):
    return json.loads(text(path))


def example(path, src, result, cutoff):
    # A fresh database and connection for every independent interruption.
    # The original and last verified copy remain present after success too.
    db = sqlite3.connect(path, isolation_level=None)
    old = {'original': src['original'], 'verified': src['verified'], 'active': 'original'}
    try:
        db.execute('CREATE TABLE copies (id TEXT PRIMARY KEY, data TEXT NOT NULL)')
        db.executemany('INSERT INTO copies VALUES(?,?)', list(old.items()))
        db.execute('BEGIN IMMEDIATE')
        updates = [
            ('INSERT INTO copies VALUES(?,?)', ('candidate', json.dumps(result['output'], sort_keys=True))),
            ('INSERT INTO copies VALUES(?,?)', ('report', json.dumps(result['report'], sort_keys=True))),
            ('UPDATE copies SET data=? WHERE id=? AND data=?', ('candidate', 'active', 'original')),
            ('COMMIT', ()),
        ]
        for n, (sql, values) in enumerate(updates):
            if n == cutoff:
                break
            changed = db.execute(sql, values)
            if n == 2:
                need(changed.rowcount == 1)
    finally:
        # No implicit commit on an unfinished transaction.
        db.close()
    reopened = sqlite3.connect(path.as_uri()+'?mode=ro', uri=True)
    try:
        stored = dict(reopened.execute('SELECT id,data FROM copies'))
        if cutoff < len(updates):
            need(stored == old)
            return 'previous'
        need(set(stored) == set(old) | {'candidate','report'} and stored['active'] == 'candidate' and
             stored['original'] == old['original'] and stored['verified'] == old['verified'] and
             json.loads(stored['candidate']) == result['output'] and json.loads(stored['report']) == result['report'])
        return 'whole'
    finally:
        reopened.close()


def run():
    need(sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode and len(sys.argv)==1)
    home = ROOT/'private/universal-effects-night'
    need(not any((home/k).exists() for k in ('PAUSE','RESERVE')))
    approved = get(BASE/'7.1/switch-review.json')
    cases = SUITE/'conversion.json'
    review = get(SUITE/'review.json')
    source = pin(Path(__file__))
    comparison = get(SUITE/'checked.json')
    need(approved['reviewer']=='chat4' and approved['accepted'] is True and
         approved['source']==source and approved['cases']==pin(cases))
    need(review['reviewer']=='chat4' and review['accepted'] is True and
         review['proposal']==pin(SUITE/'proposal.json')==comparison['proposal'] and
         get(SUITE/'proposal.json')['pins'][str(cases.relative_to(ROOT))]==pin(cases) and
         comparison['review']==pin(SUITE/'review.json')==text(HERE/'reviews/preserve.pin').decode().strip()
         and comparison['gameplay'] is False and comparison['failed']==0)
    results = {}
    with tempfile.TemporaryDirectory(prefix='ue-witness-',dir='/tmp') as folder:
        for i, case in enumerate(get(cases)):
            if case.get('expect',{}).get('status')!='stage':
                continue
            need(any(r['unit']=='conversion' and r['name']==case['name'] and r['ok'] is True
                     for r in comparison['outcomes']))
            results[case['name']] = [example(Path(folder)/f'{i}-{j}.sqlite', case['input'],
                                            case['expect']['candidate'], j) for j in range(5)]
    need(len(results)==2)
    return dict(probe=source,checked=pin(SUITE/'checked.json'),reopened=results,gameplay=False)


if __name__=='__main__':
    print(json.dumps(run(),sort_keys=True))
