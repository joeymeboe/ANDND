"""Compare new source readings to sealed #25 observations, without a writer.
A source comparison never reclassifies a movement grant or an outcome.
"""
from collections import Counter
from itertools import product
from pathlib import Path
import sys
import traceback

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'campaign/production-source'), str(ROOT)]
import atlas_extensions as source
import outcome_review35 as outcome
import seam_review_cases as old
from atlas import g, require


def locate(rule, check, marker):
    """Only one whole matching check inside a single piece of the rule."""
    require(check['unit'] == rule['unit'] == marker['unit'] and rule['source'] == check['evidence']['pin'])
    require(marker['related'] == rule['checks'] == [check['id']] and not rule['links'])
    require(rule['operators'] == [marker['mode']] and not rule['permissions'])
    cue, = rule['cues']
    require(cue['start'] == marker['offset'] and cue['end'] == marker['end'])
    require(check['evidence']['start'] == check['offset'] and check['evidence']['end'] == check['end'])
    require(check['state'] == 'bounded')
    whole = rule['complete']
    require(marker['span'][0] <= whole['start'] < whole['end'] <= marker['span'][1])
    parts = [*rule['terms'], rule['consequence']]
    for part in [cue, *parts]:
        require(whole['start'] <= part['start'] < part['end'] <= whole['end'] and not part['missing'])
    require(all(left['end'] <= right['start'] for left, right in zip(parts, parts[1:])))
    match, = [n for n, part in enumerate(parts) if part['start'] <= check['offset'] < check['end'] <= part['end']]
    if rule['mode'] == 'all':
        require(marker['mode'] == 'alternative' and len(rule['terms']) == 2 and match == 1)
        return 'predicate'
    require(rule['mode'] == marker['mode'] == 'positive' and len(rule['terms']) == 1 and match == 1)
    return 'result'


def compare():
    def read(pin):
        return old.pinned(old.BASE / ('connection-' + pin + '.json'), pin)
    matrix, coverage = read(old.MATRIX), read(old.COVERAGE)
    baseline = old.book.read()
    claims = old.trusted('atlas-claims', old.P.CLAIMS)
    regional = old.trusted('regions-v2', old.book.REGIONS)
    predicates = old.P.verified()
    latest = source.verified()
    quotes = source.bound('quoted-terms', source.QUOTES)
    evidence = outcome.verified()
    revision = matrix['revision']
    require(coverage['basis'] == old.MATRIX and old.book.REGIONS in matrix['parents'])
    for doc in [matrix, coverage, baseline, claims, predicates, latest, quotes, evidence]:
        require(doc['revision'] == revision and doc['permissions'] == [])
    require(latest['authority'] == quotes['authority'] == 'comparison-only')
    require(source.DIGEST == 'f1022bd404fb503fa387575b9cb6aea806b2664ed822a33db0b300731ddde6e7')
    require(outcome.DIGEST == '7488ccae414c8d08f29215f434a9a2ce64ca609ca7592fd510e35c2e5d47d881')
    require(evidence['results'] == [] and evidence['priority'] is evidence['activation'] is None)
    rows, status = matrix['rows'], coverage['observations']
    require(set(status) == set(rows) and Counter(status.values()) == Counter(coverage['counts']))

    markers = {v['id']: v for v in claims['markers']}
    original = {g.checksum(['cue-condition', v['unit'], i]): i
                for i, v in markers.items() if v['kind'] == 'condition'}
    previous = old.located(old.D.B.verified(), old.D.verified(), markers, predicates,
                           old.wrapped.verified(), old.headings.verified())
    known = set(previous) | {i for r in predicates['added'].values() for i in r['ids']}
    unresolved = {c['marker']: k for k, b in baseline['rows'].items()
                  for c in b['conditions'] if c['role'] == 'unresolved'}
    require(len(unresolved) == 23 and len(known & unresolved.keys()) == 6)
    additions = {}
    for doc in [quotes, latest]:
        for sid, row in doc['rows'].items():
            for key in ([row['previous']] if doc is quotes else row['prior']):
                i = original[key]
                require(i not in additions and i not in known and markers[i]['unit'] == row['unit'])
                require(predicates['held'][i]['context'] == sid)
                additions[i] = (row, key)
    require(len(additions) == 149)
    tests = {r['id']: r for r in regional['tests']}
    require(not any(case['source']['offset'] == markers[i]['offset']
                    for case in old.trusted('intro', old.INTRO)['cases'] for i in additions))

    # Count each held obligation once. An immediate neighboring span can
    # have several markers, and a nearby marker need not be an antecedent.
    held = baseline['alternatives']['held']
    direct = held.keys() & additions.keys()
    ends = {(markers[i]['unit'], markers[i]['span'][1]) for i in additions}
    nearby = {i for i in held if (markers[i]['unit'], markers[i]['span'][0]-1) in ends}
    require(len(direct) == 8 and len(nearby) == 6 and not direct & nearby)
    for i, reason in held.items():
        k = old.seal(['held-clause', i])
        require(rows[k]['owner'] == 19 and rows[k]['gap'] == reason and status[k] == 'unresolved')

    reader = source.Reader(revision)
    editor = source.J.Editor(revision)
    results = outcome.Source(revision)
    groups = {}
    def group(number):
        if number not in groups:
            raw = editor.export('source', number)
            groups[number] = (reader.bind(raw, 'source', number), results.bind(raw, 'source', number, old.COVERAGE))
        return groups[number]

    def ticket_for(i):
        rule, key = additions[i]
        number = rule['group']
        local, _ = group(number)
        token = g.checksum([source.J.E.B.BUNDLE, revision, 'source', number, key])
        ticket, = [t for t in local.offers() if t['entries'] == [token]]
        require(ticket['mode'] == rule['mode'] and ticket['permissions'] == [])
        return local, ticket

    roles = Counter()
    cases = set()
    states = Counter()
    pairs = Counter()
    for i in additions.keys() & unresolved.keys():
        rule, _ = additions[i]
        name = unresolved[i]
        b, check = baseline['rows'][name], tests[name]
        require(b['record'] == check['record'] and b['region'] == check['region'] and b['unit'] == check['unit'])
        condition, = b['conditions']
        require(condition['marker'] == i)
        roles[locate(rule, check, markers[i])] += 1
        local, ticket = ticket_for(i)
        outcomes = Counter()
        for values in product((True, False, None), repeat=len(ticket['terms'])):
            comparison = local.compare(ticket, dict(zip(ticket['terms'], values)))
            expected = 'unwritten' if False in values else 'pending' if None in values else 'inspect'
            require(comparison['status'] == expected and comparison['permissions'] == [])
            require((comparison['comparison'] is not None) == (expected == 'inspect'))
            outcomes[expected] += 1
        states.update(outcomes)
        for k, row in rows.items():
            plan = row['expect']
            if not isinstance(plan, dict) or plan.get('via') != name:
                continue
            require(row['kind'] in {'verdict', 'opt-out', 'missing-term'} and row['key'][0] == name)
            require(row['source'] == old.seal(check) and status[k] in {'passed', 'denied'} and k not in cases)
            if row['kind'] != 'missing-term':
                require(plan['context'] == [condition] and plan['evidence'] == b['source'])
                require(plan['guard'] == b['guards'] and plan['terms'] == b['requirements'])
                require(plan['dc'] == check['checks'][row['key'][1]]['dc'])
            cases.add(k)
            pairs.update(outcomes)
    require(roles == {'predicate': 4, 'result': 1} and len(cases) == 23 and sum(states.values()) == 39)
    require(pairs == {'inspect': 23, 'unwritten': 95, 'pending': 59})

    # Check #24's three conditional joins against the original records and
    # their separately issued #19 conditions. No application of effects.
    outcomes = old.directions.outcomes.verified()
    require(not outcomes['approvedEndings'])
    hits = {}
    for rec in outcomes['records']:
        for link in rec['held']:
            i = link['id']
            if i in additions:
                rule, key = additions[i]
                bound = evidence['joins'][key]
                require(bound['row'] == g.checksum(rec) and bound['claim'] == g.checksum(rule))
                require(bound['marker'] == link['source'] and bound['group'] == rec['group'] == rule['group'])
                require(not bound['permissions'] and key not in hits)
                hits[key] = i
    require(len(hits) == 3 and hits.keys() == evidence['joins'].keys())
    watched = set()
    for key, i in hits.items():
        local, ticket = ticket_for(i)
        number = additions[i][0]['group']
        _, source_result = group(number)
        address = [source.J.E.B.BUNDLE, revision, 'source', number]
        expected = g.checksum([outcome.DIGEST, address, old.COVERAGE, 'condition', [evidence['joins'][key], ticket]])
        choice, = [v for v in source_result.offers() if v['receipt'] == expected]
        require(choice['lane'] == 'condition' and not choice['permissions'])
        for value in (True, False, None):
            term, = ticket['terms']
            other, = choice['terms']
            evaluated = source_result.evaluate(choice, {other: value})
            require(evaluated['status'] == local.compare(ticket, {term: value})['status'])
            require(evaluated['activation'] is evaluated['priority'] is None)
            require(evaluated['permissions'] == evaluated['results'] == [])
            watched.add(evaluated['receipt'])
    require(len(watched) == 9)
    print('PASS 149 new marker references. No overlap with earlier readings or introductory offsets.')
    print('PASS 5 new decision links (4 predicates, 1 result), 39 comparisons joined to 23 existing cases')
    print('Result combinations', dict(sorted(pairs.items())))
    print('PASS 11 of 23 original decision links located, 12 remain open.')
    print('HOLD 71 alternatives, 8 direct references and 6 other neighboring spans. No complete new pair.')
    print('PASS 3 source outcome joins and 9 comparisons. No eligibility, priority, effect or grant issued.')


if __name__ == '__main__':
    try:
        compare()
    except Exception as err:
        print('HALT', type(err).__name__, [(x.name, x.lineno) for x in traceback.extract_tb(err.__traceback__)])
        raise SystemExit(1)
