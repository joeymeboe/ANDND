"""Check disposable origin observations. No code execution or save access."""
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

BASE = Path(__file__).resolve().parents[3]
DEV = BASE / 'evidence/production/universal-effects/dev74'


def require(value, reason):
    if not value:
        raise ValueError(reason)


def inspect(name):
    require(re.fullmatch('phone[0-9]+', name), 'expected browser evidence')
    pins = {}

    def read(file):
        raw = (DEV / name / file).read_bytes()
        pins[file] = sha256(raw).hexdigest()
        return json.loads(raw)

    proposal, review, result = map(read, ('proposal.json', 'review.json', 'result.json'))
    require(proposal['phase'] == 'browser' and review['author'] == proposal['author'] == 'chat1'
            and review['reviewer'] == 'chat4' and review['accepted'] and not review['gaps']
            and pins['proposal.json'] == review['proposal'] == result['proposal']
            and result['review'] == pins['review.json'], 'missing source decision')
    obs = result['observed']
    require(result['exit'] == 0 and obs['errors'] == [], 'incomplete run')
    rows = obs['observations']
    version = rows[0]['version']
    require(set(version) == {'contentGeneration', 'definitions', 'journalGeneration', 'map', 'rules', 'vocabulary'}
            and all(r['version'] == version for r in rows), 'changed edition')
    edition = sha256(json.dumps(version, sort_keys=True, separators=(',', ':')).encode()).hexdigest()
    state = obs['isolation']
    start, good, done = (state[k] for k in ('start', 'good', 'done'))
    require(start['format'] == 'dev74.session.1' and start['count'] == 0 and start['remote'] == start['local']
            and all(x['sentinel'] and x['format'] == start['format'] and x['edition'] == edition
                    for x in state.values() if isinstance(x, dict)), 'generation or sentinel')
    require(state['unchanged'] is True and state['heldWhileOpen'] is True, 'missing negative controls')
    for fault, field in [('alias', 'local'), ('version', 'remote')]:
        require({k for k in good if state[fault][k] != good[k]} == {field}, 'fault scope '+fault)
    require({k for k in good if good[k] != done[k]} == {'count', 'queue', 'receipts', 'remote'}
            and done['local'] == done['remote'] and done['count'] == 0, 'incorrect recovery')
    sample = {r['label']: r for r in rows if (r['seat'], r['width']) == ('ally', 320)}
    require(good['local'] == sample['offline']['head'] and good['count'] == sample['offline']['serial'],
            'wrong queue')
    quote, lost, new, paid = (sample[k] for k in ('resumed', 'stale', 'reselected', 'paid'))
    require(quote['choice'] and new['choice'] and quote['choice'] != new['choice']
            and not lost['choice'] and not paid['choice'] and state['cancel']['local'] == lost['head']
            and paid['receipt'] and len(paid['spent']) == 1, 'stale decision')
    for n, row in enumerate((quote, lost, new, paid)):
        require(row['actor'] == 'ally' and row['serial'] == quote['serial']+n
                and row['psi']['ally'] == (3 if n == 3 else 4)
                and (n == 3 or not row['receipt'] and not row['spent']), 'wrong debit or actor')
    retried=any(e['seat']=='ally' and e['width']==320 for e in obs.get('defeats',[]))
    for key in ('refresh', 'reselected', 'held', 'kept', 'mismatch'):
        frame = '320-ally-'+('retry' if retried else '')+key+'.png'
        raw = (BASE/'private/universal-effects-dev74'/name/'frames'/frame).read_bytes()
        require(sha256(raw).hexdigest() == result['frames'][frame], 'frame '+frame)
    peers = result['desktop']
    require(len(peers) == 4 and {(p['width'], p['seat']) for p in peers} ==
            {(w, k) for w in (320, 390) for k in ('hero', 'ally')}, 'coverage')
    for p in peers:
        group = [r for r in rows if r['width'] == p['width'] and r['seat'] == p['seat']]
        for label in ('return', 'offline', 'reconciled'):
            row, = (r for r in group if r['label'] == label)
            require(p['match'] and p['refused'] and p['ack'] == 2 and p['head'] == row['head']
                    and p['decisions'] == row['serial'] and row['psi'][row['seat']] == 1
                    and len(row['spent']) == 2 and (label != 'reconciled' or row['matched']), 'peer')
    return dict(tasks=['7.1','7.2','7.3'], scope='Disposable local observations only. Independent review required.',
                source=sha256(Path(__file__).read_bytes()).hexdigest(), pins=pins, edition=version,
                format=start['format'], retained=good['count'], drained=good['count']-done['count'],
                staleDebits=0, newDebits=1, decisions=sum(p['decisions'] for p in peers),
                charges=sum(p['ack'] for p in peers), alteredRefusals=len(peers))


if __name__ == '__main__':
    print(json.dumps(inspect(sys.argv[1]), sort_keys=True, indent=2))
