"""Check competing stale replies using the two approved outcomes, in memory only."""
import json
import sqlite3
import sys
from hashlib import sha256
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
EVIDENCE = ROOT / 'evidence/production/universal-effects/r1'
GROUP = EVIDENCE / 'suites/reopen'


def require(ok):
    if not ok:
        raise ValueError("Unverified reply comparison")


def raw(p):
    require(p.is_relative_to(ROOT) and p.resolve(strict=True) == p and p.stat().st_nlink == 1)
    return p.read_bytes()


def digest(p):
    return sha256(raw(p)).hexdigest()


def body(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'))


def attempt(db, proposal):
    check = proposal['condition']
    require(proposal['status'] in ('discard', 'replace'))
    change = proposal.get('change')
    paid = proposal['status'] == 'replace'
    require(bool(change) == paid)
    head = change['head'] if paid else check['head']
    state = body(change) if paid else None
    with db:
        cursor = db.execute('UPDATE choice SET head=?, anchor=NULL, payment=? WHERE head=? AND anchor=?',
                            (body(head), state, body(check['head']), body(check['anchor'])))
        return cursor.rowcount


def order(commands, first, second, current, snapshot):
    db = sqlite3.connect(':memory:')
    try:
        db.execute('CREATE TABLE choice(head TEXT NOT NULL,anchor TEXT,payment TEXT)')
        original = (body(current['head']), body(current['anchor']), None)
        db.execute('INSERT INTO choice VALUES(?,?,?)', original)
        db.commit()
        first_wins = current == snapshot
        require(attempt(db, commands[first]) == int(first_wins))
        require(attempt(db, commands[second]) == 0)
        expected = original
        if first_wins:
            paid = commands[first].get('change')
            expected = (body(paid['head']) if paid else original[0], None, body(paid) if paid else None)
        require(db.execute('SELECT * FROM choice').fetchall() == [expected])
        return 'stale' if not first_wins else first
    finally:
        db.close()


def run():
    require(sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode and len(sys.argv)==1)
    require(not any((ROOT/'private/universal-effects-night'/n).exists() for n in ('PAUSE','RESERVE')))
    cases = GROUP / 'finishchoice.json'
    verdict = json.loads(raw(EVIDENCE/'7.2/reply-review.json'))
    approval = json.loads(raw(GROUP/'review.json'))
    compared = json.loads(raw(GROUP/'checked.json'))
    for decision in (verdict, approval):
        require(decision['reviewer']=='chat4' and decision['author']=='chat1' and
                decision['accepted'] is True and decision['gaps']==[])
    require(verdict['source']==digest(Path(__file__)) and verdict['cases']==digest(cases))
    require(verdict['proposal']==approval['proposal']==digest(GROUP/'proposal.json')==compared['proposal'])
    require(json.loads(raw(GROUP/'proposal.json'))['pins'][str(cases.relative_to(ROOT))]==digest(cases))
    require(compared['review']==digest(GROUP/'review.json')==raw(HERE/'reviews/reopen.pin').decode().strip())
    require(compared['failed']==0 and compared['gameplay'] is False)
    results = [(t['unit'],t['name'],t['ok']) for t in compared['outcomes']]
    rows = json.loads(raw(cases))
    require(results==[('finishchoice',t['name'],True) for t in rows])
    table = {t['name']:t for t in rows}
    evidence = {}
    for who in ('caster','companion'):
        confirm = table[who+' resume and confirm']
        cancel = table[who+' discard only the pending choice']
        commands = {'confirm':confirm['expect'],'cancel':cancel['expect']}
        snapshot = commands['cancel']['condition']
        owner = confirm['input']['owner']
        require(snapshot==commands['confirm']['condition']==dict(head=owner['scope']['head'],
                                                                anchor=owner['recovery']['anchor']))
        require(cancel['input']['owner']==owner and cancel['input']['stored']==confirm['input']['stored'])
        paid = commands['confirm']['change']
        require(paid['expected']==snapshot['head']['digest'] and
                paid['stored']['receipt']['command']==paid['outbox']['command'] and
                paid['head']['revision']==snapshot['head']['revision']+1)
        checks = {a+'-'+b:order(commands,a,b,snapshot,snapshot) for a in commands for b in commands}
        checks['other-choice'] = order(commands,'confirm','cancel',
            dict(snapshot,anchor=dict(snapshot['anchor'],decision='0'*64)),snapshot)
        checks['new-revision'] = order(commands,'cancel','confirm',
            dict(snapshot,head=dict(snapshot['head'],revision=paid['head']['revision'])),snapshot)
        require(checks['other-choice']==checks['new-revision']=='stale')
        evidence[who] = checks
    return dict(source=digest(Path(__file__)),comparison=digest(GROUP/'checked.json'),
                gameplay=False,serialized=evidence)


if __name__ == '__main__':
    print(json.dumps(run(),sort_keys=True))
