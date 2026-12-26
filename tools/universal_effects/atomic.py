"""2.7 disposable transaction-boundary fault probe. No file store or JS."""
from pathlib import Path
from hashlib import sha256
import json
import sqlite3

ROOT = Path(__file__).resolve().parents[2]
GROUP = ROOT / 'evidence/production/universal-effects/r1/suites/settlement'


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def need(ok):
    if not ok:
        raise ValueError("Unverified atomic probe")


def run():
    home = ROOT/'private/universal-effects-night'
    need(not any((home/k).exists() for k in ('RESERVE','PAUSE')))
    pin = ROOT/'tools/universal_effects/reviews/settlement.pin'
    need(pin.read_text().strip()==digest(GROUP/'review.json'))
    review = json.loads((GROUP/'review.json').read_text())
    need(review['reviewer']=='chat4' and review['accepted'] is True and
         review.get('atomic')==digest(Path(__file__)) and review['proposal']==digest(GROUP/'proposal.json'))
    proposal = json.loads((GROUP/'proposal.json').read_text())
    vectors = GROUP/'commit.json'
    need(proposal['pins'][str(vectors.relative_to(ROOT))]==digest(vectors))
    result = json.loads((GROUP/'checked.json').read_text())
    need(result['proposal']==review['proposal'] and result['review']==digest(GROUP/'review.json') and
         result['failed']==0 and result['gameplay'] is False)
    tests = json.loads(vectors.read_text())
    reports = {}
    for case in tests:
        wanted = case.get('expect',{})
        if wanted.get('status') != 'append':
            continue
        need(any(r['name']==case['name'] and r['unit']=='commit' and r['ok'] is True for r in result['outcomes']))
        # Each value in the exact compared append is an independent durable row.
        rows = [('head', wanted['receipt']['after']), ('order',wanted['order'])]
        rows.extend(('tx.'+k,v) for k,v in wanted['transaction'].items())
        rows.extend((k,wanted[k]) for k in ('receipt','outbox','reissue'))
        previous = {'head':wanted['expected']}
        target = dict(rows)
        for stop in range(len(rows)+2):
            db = sqlite3.connect(':memory:',isolation_level=None)
            try:
                db.execute('CREATE TABLE saved (id TEXT PRIMARY KEY, body TEXT NOT NULL)')
                save='INSERT OR REPLACE INTO saved VALUES(?,?)'
                db.execute(save,('head',json.dumps(previous['head'])))
                db.execute('BEGIN IMMEDIATE')
                for n,(key,value) in enumerate(rows):
                    if n==stop:
                        break
                    db.execute(save,(key,json.dumps(value)))
                switched = stop>len(rows)
                db.execute('COMMIT' if switched else 'ROLLBACK')
                actual={k: json.loads(v) for k,v in db.execute('SELECT id,body FROM saved')}
                need(actual==(target if switched else previous))
            finally:
                db.close()
        reports[case['name']]=len(rows)+2
    need(len(reports)>=4)
    print(json.dumps(dict(source=digest(Path(__file__)), checked=digest(GROUP/'checked.json'),
                          rollbackOrWhole=reports,total=sum(reports.values()),gameplay=False)))


if __name__=='__main__':
    run()
