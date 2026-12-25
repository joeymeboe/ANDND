"""Independent replay checks for offline source acceptance tests.

Input is a reviewed local area and a synthetic play that has finished each
confirmation. This subset covers named routes, scoped discovery, one-owner
items, direct speech to named listeners and ability rolls. Unspecified clock,
battle, remote adjudication and other commands fail closed or stay separate.
No game writer, live play, network or JavaScript runtime is used.
"""
from collections import Counter
from hashlib import sha256
import json

from .source_review import index, require

GROUPS = ('places', 'people', 'facts', 'items', 'events', 'routes')
PLAYERS = ('hero', 'ally')
ACTION_KEYS = {
    **{name: {'verb'} for name in ('group', 'switch', 'confirm', 'cancel')},
    **{name: {'verb', 'id'} for name in ('go', 'inspect', 'check', 'reveal', 'give', 'take', 'talk', 'finish')},
    'ask': {'verb', 'text'}, 'report': {'verb', 'fact'}
}


def fingerprint(value):
    payload = json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
    return sha256(payload.encode('utf-8')).hexdigest()


def throw(seed, sides, version):
    """Reproduce the current stream, including rejection, and the legacy stream."""
    require(version in (1, 2) and 2 <= sides <= 100, 'unsupported throw')
    limit = (1 << 32) // sides * sides
    mask = (1 << 32) - 1
    while True:
        if version == 2:
            seed = (seed + 0x9E3779B9) & mask
            x = seed
            for shift, multiplier in [(16, 0x21F0AAAD), (15, 0x735A2D97)]:
                x = ((x >> shift) ^ x) * multiplier & mask
            x ^= x >> 15
        else:
            seed = x = (1664525 * seed + 1013904223) & mask
        if x < limit:
            return seed, 1 + x % sides


def modifier(level, actor, skill):
    """Independent reference for the two standard test travelers."""
    require(level in (1, 5) and actor in PLAYERS, 'unsupported party')
    wizard = actor == 'hero'
    charisma = int(wizard and level == 5)
    proficiency = 2 if level == 1 else 3
    wisdom = 2 if wizard else 1
    values = {'Persuasion': charisma, 'Deception': charisma, 'Stealth': 2,
              'Perception': wisdom + proficiency, 'Survival': wisdom + proficiency,
              'Insight': wisdom + (proficiency if wizard else 0),
              'Investigation': 3 + proficiency if wizard else -1}
    require(skill in values, 'unverified skill')
    return values[skill]


def audit(area, play):
    """Reconstruct a bounded story, compare its committed state and return counts."""
    require(area.get('format') == 1 and area['rules'] == '5e-2014' and area['clock'] is None,
            'unsupported story format or clock')
    body = {k: v for k, v in area.items() if k != 'digest'}
    records = {}
    for group in GROUPS:
        records[group] = index(body[group], 'id')
        body[group] = sorted(body[group], key=lambda r: r['id'])
    require(fingerprint(body) == area['digest'], 'unexpected area revision')
    require(all(play[k] == area[k] for k in ('campaign', 'area', 'digest')), 'unrelated play')
    require(play['writer'] == 'app' and play['epoch'] == 0 and play['version'] == 1,
            'unsupported writer or version')
    require(len(set().union(*(set(d) for d in records.values()))) == sum(map(len, records.values())),
            'identity collision')
    people, facts, places = (records[g] for g in ('people', 'facts', 'places'))
    require(area['entry'] in places, 'unknown entry')
    locations = {key: area['entry'] for key in PLAYERS}
    owners = {i['id']: i['at'] for i in area['items']}
    known = {key: [] for key in PLAYERS}
    actor = 'hero'
    grouped, pending, ending = False, None, None
    heard, attempts, shared, rolls = [], [], [], []
    flags, seen, directions = Counter(), set(), set()
    seed = play['seed']
    require(type(seed) is int and 0 <= seed < 2**32, 'invalid seed')
    rng = play.get('rng', 1)
    require(rng in (1, 2), 'unknown stream')

    def permitted(row):
        return set(row.get('needs', ())).issubset(known[actor])

    def teach(fact, target):
        require(fact in facts, 'unknown discovery')
        if fact not in known[target]:
            known[target].append(fact)

    for number, h in enumerate(play['history'], 1):
        action, receipt = h['action'], h['id']
        command = {k: play[k] for k in ('campaign', 'digest', 'play', 'writer', 'epoch')}
        command.update(actor=actor, head=number - 1, id=receipt, action=action)
        require(h['turn'] == number and h['actor'] == actor and receipt not in seen and
                fingerprint(command) == h['body'], 'wrong command receipt')
        seen.add(receipt)
        other = 'ally' if actor == 'hero' else 'hero'
        here = locations[actor]
        together = here == locations[other]
        audience = [actor]
        verb, key = action['verb'], action.get('id')
        require(set(action) == ACTION_KEYS.get(verb), 'unsupported command shape')
        flags[verb] += 1
        require(h['words'] == (action['text'] if verb == 'ask' else ''), 'wrong submitted words')
        if pending:
            require(verb in ('cancel', 'confirm'), 'unresolved decision')
            if verb == 'confirm':
                verb, key = pending
            pending = None
        elif verb in ('finish', 'check', 'give'):
            pending = (verb, key)
            if verb == 'give':
                require(together and owners.get(key) == actor, 'unavailable transfer')
            else:
                evt = records['events'][key]
                require(evt['on'] == verb and evt['at'] == here and permitted(evt),
                        'unavailable decision')
                if verb == 'check':
                    require(actor + '/' + key not in attempts and evt['fact'] not in known[actor],
                            'repeated ability check')
                else:
                    require(ending is None, 'repeated stopping decision')
            verb = 'offer'
        elif verb in ('confirm', 'cancel'):
            raise ValueError('decision missing')
        if verb in ('offer', 'cancel'):
            pass
        elif verb == 'switch':
            actor, audience = other, []
        elif verb == 'group':
            require(together and (area.get('encounter') or area['routes']), 'invalid group formation')
            grouped = not grouped
            audience.append(other)
        elif verb == 'go':
            edge = records['routes'][key]
            require(permitted(edge) or key in shared, 'trip through unavailable route')
            if here == edge['from']:
                there = edge['to']
            else:
                require(here == edge['to'] and edge['back'], 'invalid reverse crossing')
                there = edge['from']
            require(there in places and there != here, 'missing destination')
            directions.add((here, there))
            locations[actor] = there
            if grouped:
                require(together, 'remote follower')
                locations[other] = there
                audience.append(other)
                if edge.get('needs') and key not in shared:
                    shared.append(key)
        elif verb in ('take', 'give'):
            require(key in owners, 'unknown item')
            if verb == 'take':
                require(owners[key] == here, 'unavailable item')
                owners[key] = actor
            else:
                require(owners[key] == actor and together, 'unavailable handoff')
                owners[key] = other
            if together:
                audience.append(other)
        elif verb == 'talk':
            require(people[key]['at'] == here, 'absent speaker')
            for evt in body['events']:
                if evt['on'] == 'talk' and evt['person'] == key:
                    require(key in facts[evt['fact']]['knows'], 'speaker lacks claimed knowledge')
                    teach(evt['fact'], actor)
        elif verb == 'report':
            k = action['fact']
            require(together and k in known[actor] and k not in known[other], 'unsupported report')
            teach(k, other)
            audience.append(other)
        elif verb == 'ask':
            words = action['text']
            matches = [k for k, p in people.items() if p['at'] == here and
                       words.casefold().startswith('tell ' + p['name'].casefold() + ' ')]
            require(len(matches) == 1, 'only explicit addressed speech is supported')
            pending = ('say', matches[0])
        elif verb == 'say':
            heard.append(dict(turn=number, by=actor, to=key, text=play['history'][number - 2]['words']))
        elif verb in ('inspect', 'reveal', 'check', 'finish'):
            evt = records['events'][key]
            require(evt['on'] == verb and evt['at'] == here and permitted(evt), 'event unavailable')
            if verb == 'finish':
                require(ending is None, 'duplicate outcome')
                ending, audience = key, list(PLAYERS)
            elif verb == 'check':
                attempts.append(actor + '/' + key)
                seed, value = throw(seed, 20, rng)
                add = modifier(area.get('startLevel', 5), actor, evt['skill'])
                row = dict(id=receipt, actor=actor, event=key, sides=20, value=value, add=add)
                if actor == 'ally' and evt['skill'] == 'Stealth':
                    seed, second = throw(seed, 20, rng)
                    row.update(second=second, chosen=min(value, second))
                row['success'] = row.get('chosen', value) + add >= evt['dc']
                rolls.append(row)
                if row['success']:
                    teach(evt['fact'], actor)
            else:
                require(evt['fact'] not in known[actor], 'repeated discovery')
                teach(evt['fact'], actor)
        else:
            raise ValueError('unsupported story decision')
        require(audience == h['audience'], 'wrong witness set')
    expected = dict(at=locations, owners=owners, grouped=grouped, known=known, actor=actor,
                    attempts=attempts, memory=heard, sharedRoutes=shared, rolls=rolls, tick=0,
                    random=seed, ending=ending, ended=0 if ending else None, scheduled=[], cancelled=[],
                    revision=len(seen), pending=None)
    require(pending is None and all(fingerprint(play[k]) == fingerprint(v) for k, v in expected.items()),
            'committed state disagrees with replay')
    return dict(commands=len(seen), rolls=len(rolls), moves=len(directions), reports=flags['report'],
                memories=len(heard), stoppingChoices=int(ending is not None))
