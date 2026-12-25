"""Build an immutable review program from explicit declarations. No campaign activation."""
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile
import json
import os
import re
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from campaign.conversion import compile as src, batches
from roster_v2 import BASE, private, require, encode

seal = batches.fingerprint
SOURCE = '5927327b3ab95877d76e5e2314aee8b98122ae65c5062f5b4504115f1bacddfd'
PINS = {
    'identities': 'f8263ab58c424f1e4b10176db86a340faba5a84d6c0ccef4465c4515fa24c971',
    'assignments': '0ffcafa3688def7686212c839457a83e3fe8fafaf8b3857acca1376c012652e6',
    'branchbook': 'b2df77ae0cfc81786ca345250f6fd4629fa4e0ef6b35fe195eb09b7eb0570bd5',
    'conditions': '216e08c0eed7a0cd0523d8f179543ff180e21916768802b5b461d70f9beaa0e9',
    'timing': '0d7ed855afcb76f46ece43d2bbf38dfff61c6d882eef8f8390c1143ad5458770',
    'outcome-sources': 'b61c99d728e0d29657cfc4f93a63ddffbd2870c023d846f8221223b7a4395eaa',
    'regions-v2': 'afe8897e0e215614dea39bdc06fa161575d50ff5f51c5a9c0d9c9d564b635a4b',
}
FOLDER = BASE/'optical-v1'


def checked(path, expected):
    private(path.parent, True)
    private(path)
    raw = path.read_bytes()
    require(sha256(raw).hexdigest() == expected)
    return json.loads(raw)


def inputs():
    private(BASE.parent.parent, True)
    private(BASE.parent, True)
    private(BASE, True)
    parts = {name: checked((BASE if name in ('regions-v2', 'outcome-sources') else FOLDER)/(name+'.json'), head)
             for name, head in PINS.items()}
    return checked(src.SOURCE/'package.json', SOURCE)['records'], parts


def identity(row):
    k = row['kind']
    return k+'-'+sha256(('identity-v1|'+k+'|'+row['id']).encode()).hexdigest()


def measure(raw):
    m = re.fullmatch(r'([1-9]|1[0-9]|20)d(4|6|8|10|12|20)', raw)
    require(m)
    return dict(number=int(m[1]), sides=int(m[2]), source=seal(raw))


def build():
    rows, parts = inputs()
    ids = {r['id']: identity(r) for r in rows}
    originals = {ids[r['id']]: r for r in rows}
    identities = parts['identities']
    revision = identities['revision']
    for name, data in parts.items():
        if name == 'regions-v2':
            require(data['authority'] == 'rehearsal-only')
        else:
            require(data['revision'] == revision and not data['permissions'])
    book = parts['branchbook']
    timing = parts['timing']
    conditions = parts['conditions']
    sites = parts['assignments']
    require(book['inputs'][0] == PINS['regions-v2'] and book['inputs'][3] == PINS['conditions'])
    require(book['inputs'][5] == sites['inputs'][0] == PINS['identities'])
    require(timing['parent'] == PINS['outcome-sources'] and timing['conditions'] == PINS['conditions'])
    records = identities['records']['entries']
    require(len(ids) == len(rows) == len(records) and set(originals) == set(records))

    def terms(data):
        if type(data) is list:
            return [terms(v) for v in data]
        if type(data) is dict:
            return {k: terms(v) for k, v in data.items()}
        if type(data) is str:
            return ids.get(data, seal(data))
        require(data is None or type(data) in (bool, int))
        return data

    branches, predicates, measures = (defaultdict(list) for _ in range(3))
    for name, decision in book['rows'].items():
        branches[decision['unit']].append(name)
    for name, predicate in conditions['rows'].items():
        predicates[conditions['contexts'][predicate['context']]['unit']].append(name)
    for row in parts['outcome-sources']['times']:
        if row['amount'] or row['id'] in timing['approved']:
            measures[row['unit']].append(row['id'])
    chosen = {}
    blocked = Counter()
    for name, raw in originals.items():
        origin = records[name]
        require(raw['access'] == 'gm' and origin['source'] == seal(raw) and raw['kind'] == origin['kind'])
        require([e['unit'] for e in origin['citations']] == raw['evidence'])
        require(origin['uses'] == [ids[v] for v in raw['refs']])
        for e in origin['citations']:
            require(identities['records']['sites'][e['unit']]['source'] == e['pin'])
        if raw['basis'] != 'explicit' or raw['kind'] in ('map', 'overview', 'feature'):
            blocked[raw['kind']] += 1
            continue
        require(raw['kind'] != 'route')
        require(all(originals[v]['basis'] == 'explicit' for v in origin['uses']))
        # A shared page is only a review lead. It must never satisfy a predicate.
        hints = [[seal([unit, branches[unit], predicates[unit], measures[unit]]),
                  len(branches[unit]), len(predicates[unit]), len(measures[unit])] for unit in raw['evidence']]
        chosen[name] = dict(kind=raw['kind'], source=origin['source'], refs=origin['uses'],
                            terms=terms(raw['data']), citations=seal(origin['citations']), context=hints,
                            assignments=[])
    for pin, row in sites['associations'].items():
        obj = chosen[row['id']]
        require(row['source'] == obj['source'] and row['kind'] == obj['kind'])
        require(row['trigger'] == 'unresolved' and row['coordinates'] is None)
        require(row['place'] in obj['refs'] and chosen[row['place']]['kind'] == 'place')
        obj['assignments'].append(dict(id=pin, place=row['place'], proof=seal(row)))

    def one(kind, field):
        name, = [k for k, r in chosen.items() if r['kind'] == kind and field in r['terms']]
        return dict(id=name, **chosen[name]['terms'])

    quest = one('quest', 'choices')
    access = one('event', 'descentFt')
    decision = one('event', 'branches')
    complete = one('event', 'requires')
    matches = one('event', 'matches')
    presence = one('event', 'subjects')
    attempt = one('event', 'attemptBy')
    alert = one('event', 'investigate')
    stages = one('event', 'stages')
    delayed = one('event', 'delayDays')
    duration = originals[delayed['id']]['data']
    delayed.update(delayDays=measure(duration['delayDays']), durationHours=measure(duration['durationHours']))
    require(quest['entry'] == complete['destination'] and quest['complete'] == complete['id'])
    require(quest['access'] == access['id'] and quest['decision'] == decision['id'])
    require(quest['choices'] == decision['branches'] and complete['quest'] == quest['id'])
    require(quest['initialLevel'] < quest['onAccessLevel'] < quest['onEscapeLevel'])
    require(set(stages['changes']) == {decision['id'], *decision['branches']})
    require(all(chosen[v]['terms']['next'] == complete['id'] for v in decision['branches']))
    require(presence['followup'] == attempt['id'] and attempt['permanent'] == matches['id'])
    require(presence['at'] == attempt['at'] and presence['subjects'] == attempt['attemptBy'])
    require(sorted(m['subject'] for m in matches['matches']) == sorted(presence['subjects']))
    for row in matches['matches']:
        actor = chosen[row['subject']]['terms']
        item = chosen[row['carry']]['terms']
        require(actor['rest'] == item['rest'] == row['destination'] and item['child'] == row['subject'])
        require(actor['at'] == item['at'] == presence['at'] and actor['manifestation'] == presence['id'])
    subject = chosen[alert['subject']]['terms']
    require(subject['sharedState'] == alert['id'] and subject['triggers'] == [v['at'] for v in alert['triggers']])
    memberships = []
    for key, row in chosen.items():
        if row['kind'] != 'relation':
            continue
        edge = row['terms']
        require(chosen[edge['membership']]['kind'] == 'faction' and chosen[edge['subject']]['kind'] == 'npc')
        memberships.append(dict(id=key, **edge))
    require(len(memberships) == 2)
    require(sum(r['kind'] == 'event' for r in chosen.values()) == 11)
    return dict(format=1, authority='explicit-review-only', permissions=[], revision=revision, parents=PINS,
                package=SOURCE, records=chosen, held=dict(blocked), quest=quest, access=access, decision=decision,
                complete=complete, matches=matches, presence=presence, attempt=attempt, alert=alert,
                stages=stages, delayed=delayed, memberships=memberships)


def publish(program):
    data = encode(program)
    path = BASE/'outcome-program.json'
    if not path.exists():
        with NamedTemporaryFile(dir=BASE, prefix='outcome-', delete=False) as handle:
            try:
                handle.write(data)
                handle.flush()
                os.fsync(handle.fileno())
                os.link(handle.name, path)
            finally:
                Path(handle.name).unlink(missing_ok=True)
    private(path)
    require(path.read_bytes() == data)
    return sha256(data).hexdigest()


if __name__ == '__main__':
    try:
        print('Sealed review program', publish(build()))
    except Exception as exc:
        point = exc.__traceback__
        while point.tb_next:
            point = point.tb_next
        raise SystemExit('Outcome program stopped at line '+str(point.tb_lineno)) from None
