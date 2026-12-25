"""Offline decision joins. Never write the source index, a save or a game grant."""
from collections import Counter, defaultdict
from itertools import product
import json
from pathlib import Path
import sys
import traceback

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'campaign/production-source'), str(ROOT)]
from atlas import ATLAS, g, pin, require
import atlas_review36 as source
import decision_context37 as decision
import delayed_context37 as clock
import ending_review38 as ending
import intro_witness37 as intro
import region_references39 as references
import region_sources38 as regional
import return39
import seam_review_cases as archive
import source_register38 as register


def expected(lane, values):
    if lane == 'expiry-any':
        return 'expired' if True in values else 'pending' if None in values else 'continuing'
    if False in values:
        return 'base-reference' if lane == 'threshold' else 'unwritten'
    if None in values:
        return 'pending'
    return {'directive': 'reading-trigger', 'threshold': 'other-threshold'}.get(lane, 'inspect')


def compare(matrix, record, cases):
    revision = matrix['revision']
    cuts = decision.verified()
    latest = {r['check'] for r in cuts['rows'].values()}
    held = {r['check'] for r in cuts['held'].values()}
    require(Counter(r['lane'] for r in cuts['held'].values()) == dict(disputed=3, adjacent=1, modifier=1))
    require(held.isdisjoint(latest) and len(held) == 5 and len(latest) == 6)
    active = set(cases.values()) - held
    targets, excluded, attached = set(), set(), set()
    for key, row in matrix['rows'].items():
        case = row['expect'].get('via') if type(row['expect']) is dict else None
        if case in held:
            excluded.add(key)
        elif case in active:
            (attached if row['kind'] == 'attached' else targets).add(key)
    require(len(excluded) == 41 and len(attached) == 2 and len(targets) == 96)
    publisher = source.Editor(revision)
    review, reopened = return39.Review(revision), return39.Review(revision)
    current = g.checksum(['review', 1])
    other = g.checksum(['review', 2])
    counts, states = Counter(), Counter()
    found, covered, receipts = set(), set(), set()

    def deny(fn, *args):
        try:
            fn(*args)
        except ValueError:
            counts['refused'] += 1
            return
        raise AssertionError

    def observed(key):
        return dict(observation=key, permissions=[],
                    proof=archive.seal([archive.COVERAGE, key, matrix['rows'][key], record['observations'][key]]))

    # Derive the search scope from the original bundle, including every
    # withheld decision. An omitted or extra offer must fail the set check.
    groups = [int(number) for number, block in archive.D.B.verified()['groups'].items()
              if any(r['id'] in cases for r in block['records'])]
    for group in groups:
        raw = publisher.export('source', group)
        actor = review.bind(raw, 'source', group, lambda: current)
        resumed = reopened.bind(raw, 'source', group, lambda: current)
        tickets = actor.offers()
        require(tickets == resumed.offers())
        deny(review.bind, raw, 'story', group, lambda: current)
        deny(review.bind, raw, 'source', (group + 1) % 25, lambda: current)
        deny(review.bind, raw + b' ', 'source', group, lambda: current)
        if not tickets:
            continue
        superseded = review.bind(raw, 'source', group, lambda: other)
        for ticket in tickets:
            samples = actor.observations(ticket)
            lane, terms = ticket['lane'], ticket['terms']
            case, = {matrix['rows'][o['observation']]['expect']['via'] for o in samples}
            require(case in active and case not in found and not ticket['permissions'])
            found.add(case)
            require(len(terms) == (2 if lane in ('conjunction', 'expiry-any') else 1))
            require(len(set(terms)) == len(terms))
            if case in latest:
                require({r['lane'] for r in cuts['rows'].values() if r['check'] == case} == {lane})
                counts['new_assignments'] += 3 ** len(terms)
            for sample in samples:
                key = sample['observation']
                require(key in targets and key not in covered and sample == observed(key))
                covered.add(key)
                row = matrix['rows'][key]
                history = {'missing-term': 'denied', 'opt-out': 'withdrawn'}.get(row['kind'])
                if history is None:
                    outcome = row['expect']
                    history = 'passed-check' if outcome['total'] >= outcome['dc'] else 'failed-check'
                if case in latest:
                    states[record['observations'][key]] += 1
                for values in product((True, False, None), repeat=len(terms)):
                    facts = dict(zip(terms, values, strict=True))
                    result = actor.compare(ticket, sample, facts)
                    require(result == resumed.compare(*json.loads(g.encode([ticket, sample, facts]))))
                    require(result['history'] == history and result['disposition'] == record['observations'][key])
                    require(result['status'] == expected(lane, values))
                    ref = row['kind'] == 'verdict' and result['status'] in ('inspect', 'base-reference')
                    require((result['reference'] is not None) == ref and result['receipt'] not in receipts)
                    receipts.add(result['receipt'])
                    require(result['permissions'] == [] and all(result[k] is None for k in
                            ('activation', 'eligibility', 'decision', 'effect', 'writer', 'ending')))
                    counts['new_combinations'] += case in latest
                    counts[history] += 1
            for bad in [dict(ticket, lane='execute'), dict(ticket, permissions=['travel']), dict(ticket, terms=[])]:
                deny(actor.compare, bad, sample, facts)
            for bad in [{}, dict(facts, guard=True), {**facts, terms[0]: 1}, {**facts, terms[0]: 'unknown'}]:
                deny(actor.compare, ticket, sample, bad)
            for bad in [dict(sample, proof=other), dict(sample, disposition='passed'), observed(min(attached)),
                        observed(min(excluded)), observed(min(targets - {o['observation'] for o in samples}))]:
                deny(actor.compare, ticket, bad, facts)
            deny(superseded.compare, ticket, sample, facts)
            current, other = other, current
            deny(actor.compare, ticket, sample, facts)
            deny(actor.observations, ticket)
            deny(actor.offers)
            current, other = other, current
    require(found == active and covered == targets and len(found) == 17 and len(receipts) == 438)
    require(states == dict(passed=18, denied=16) and counts['new_assignments'] == 24)
    require(counts['new_combinations'] == 144)
    print('PASS 18 of 23 marker links, 17 source decisions, 96 archived obligations, 438 restored comparisons.')
    print('PASS 7 added links, 6 decisions, 18 passing tests and 16 denials. 24 assignments, 144 comparisons.')
    print('PASS', counts['refused'], 'refusals. No substituted guards, changed thresholds or stale review heads.')
    print('HOLD 5 marker links covering 41 obligations. Two attached results retain separate decisions.')


def boundaries(matrix, record, cases):
    """Check each held edge against its own register, never by matching labels."""
    revision = matrix['revision']
    scene = regional.J.C.verified()
    directions = regional.J.verified()
    regions = regional.verified()
    world = regional.world()
    timing = clock.verified()
    origins = archive.trusted('outcome-sources', ending.H.O.SOURCE)
    conclusions = ending.H.O.verified()
    local = ending.verified()
    require(all(d['revision'] == revision and not d['permissions']
                for d in (scene, directions, regions, timing, origins, conclusions, local)))
    require(not directions['shared'] and not regions['approved'] and not world['approved'])
    require(world['sourceRevision'] == revision and all(not r['directedSeams'] for r in world['regions'].values()))
    require(not conclusions['approvedEndings'] and not local['conclusions'] and local['activation'] is None)
    cues = {r['marker']: r for r in origins['markers']}
    seen, delayed = set(), set()
    held, directions_found = Counter(), Counter()
    for key, row in matrix['rows'].items():
        if record['observations'][key] != 'unresolved':
            continue
        require(row['gap'] and row['script'] is None)
        held[row['owner']] += 1
        if row['kind'] == 'hypothesis':
            link, _ = row['key']
            route = row['expect']
            identifier = archive.seal([regional.J.C.ROUTES, link, route['start'], route['end']])
            entry = scene['rows'][identifier]
            require(identifier not in seen and entry['edge'] == row['source'] and entry['condition'] == route['gate'])
            seen.add(identifier)
            require(scene['rows'][entry['reverse']]['reverse'] == identifier)
            if route['staged']:
                require(entry['observed'] and identifier not in regions['excluded'])
                directions_found['local'] += 1
                continue
            prior = directions['excluded'][identifier]
            latest = regions['excluded'][identifier]
            require(prior['proof'] == g.checksum(entry) and latest['basis'] == g.checksum(prior))
            require(prior['reason'] == latest['block'] == entry['status'] and not latest['permissions'])
            require(latest['opposite'] == entry['reverse'] and regions['excluded'][entry['reverse']]['opposite'] == identifier)
            directions_found[latest['block']] += 1
        if row['kind'] == 'cue':
            cue = cues.pop(row['key'])
            require(cue['state'] == 'withheld' and row['owner'] == (23 if cue['kind'] == 'delayed' else 24))
            if row['owner'] == 23:
                token = g.checksum(['cue-delayed', cue['unit'], cue['id']])
                delay = timing['rows'][token]
                require(delay['context'] == g.checksum(cue) and not delay['permissions'] and not delay['audience'])
                require(delay['writer'] is delay['activation'] is None and set(delay['checks']).isdisjoint(cases.values()))
                delayed.add(token)
    require(seen == scene['rows'].keys() and delayed == timing['rows'].keys() and not cues)
    require(held == {15: 5, 19: 71, 22: 144, 23: 39, 24: 25})
    require(directions_found == {'local': 32, 'external-seam': 4, 'inferred': 108})
    old = {r['id']: r for r in conclusions['records']}
    for k, row in local['rows'].items():
        prior = old[k]
        require(row['basis'] == g.checksum(prior) and not row['permissions'] and row['effect'] is None)
        require(set(row['markers']) == {g.checksum(['cue-condition', prior['unit'], m['id']]) for m in prior['held']})
        require(cases.keys().isdisjoint(row['markers']))
    require(len(local['rows']) == 4 and sum(r['complete'] for r in local['rows'].values()) == 1)
    print('HOLD 144 directions including 32 local overlaps, 108 inferred and 4 external. No regional seam.')
    print('HOLD 39 delayed and 25 outcome cues. Four local comparisons supply no approved ending.')


def additions(rev, markers, cases):
    """Neither a new source span nor a map citation may silently displace a decision."""
    scans = register.scans()['rows']
    added = {r['marker'] for r in scans.values()}
    require(len(added) == len(scans) == 5 and added.isdisjoint(cases))
    areas = regional.verified()
    geo = regional.S.pinned(regional.S.ROOT / 'markers38.json', references.MARKERS)
    counts = references.Reviewer(rev).counts()
    require(counts['cross-group-window'] == 2 and counts.get('extended-window', 0) == 0)
    targets = {i for area in geo['regions'].values() for i, row in area.items()
               if row.get('window') is not None}
    links = {k for k, r in areas['references'].items()
             if r['source'] != r['destination'] and r['target'] in targets}
    edges = archive.trusted('atlas', ATLAS)['edges']
    fitted = [r for r in edges if g.checksum(['reference', r['id']]) in links]
    require(len(fitted) == len(links) == 2)
    spans = [(r['unit'], r['whole']['start'], r['whole']['end']) for r in scans.values()]
    spans.extend((r['unit'], r['offset'], r['end']) for r in fitted)
    checks = archive.trusted('regions-v2', archive.book.REGIONS)['tests']
    prior = [(r['unit'], r['offset'], r['end']) for r in checks]
    prior.extend((r['unit'], *r['span']) for i, r in markers.items()
                 if g.checksum(['cue-condition', r['unit'], i]) in cases)
    require(len(prior) == 164 + 23)
    require(not any(u == v and x < b and a < y for u, x, y in spans for v, a, b in prior))
    print('PASS 5 additional readings and 2 cross-group map references fall outside all 164 checks and 23 contexts.')
    return added


def clauses(matrix, record, cases):
    """Recheck antecedents after the later optical and outcome reviews."""
    rev = matrix['revision']
    ledger = register.current(rev)
    remaining = {k for group in ledger['groups'].values() for k, item in group['issues'].items() if item['need']}
    markers = {m['id']: m for m in archive.trusted('atlas-claims', archive.P.CLAIMS)['markers']
               if m['kind'] == 'condition'}
    added = additions(rev, markers, cases)
    previous = {k for group in ending.Review(rev).outstanding().values() for k in group}
    completed = {k for r in register.verified()['rows'].values() for k in r['markers']}
    require(remaining == previous - completed - added and len(completed) == 20)
    prior = source.T.verified()
    quoted = source.bound('quoted-terms', source.T.QUOTES)
    candidates = {k for r in (prior['rows'] | prior['held']).values() for k in r['prior']}
    candidates.update(r['previous'] for r in quoted['rows'].values())
    require(len(candidates) == 662 and len(remaining) == 340 and remaining <= candidates)
    available = candidates - remaining
    known = {i for i, m in markers.items() if g.checksum(['cue-condition', m['unit'], i]) in available}
    require(len(known) == 322)
    ends = defaultdict(list)
    for i, m in markers.items():
        ends[m['unit'], m['span'][1]].append(i)
    held = archive.book.read()['alternatives']['held']
    adjacent = {i: ends[markers[i]['unit'], markers[i]['span'][0]-1] for i in held}
    nearby = {i for i, before in adjacent.items() if known.intersection(before)}
    both = nearby & known
    require(len(known & held.keys()) == 25 and len(nearby) == 8 and len(both) == 1)
    for i in both:
        earlier, = adjacent[i]
        # The existing pair rule requires a leading positive clause and
        # an initial alternative. Both structural requirements fail here.
        require(markers[earlier]['mode'] == 'exception' and markers[i]['offset'] != markers[i]['span'][0])
    for i, reason in held.items():
        key = archive.seal(['held-clause', i])
        require(record['observations'][key] == 'unresolved' and matrix['rows'][key]['gap'] == reason)
    print('HOLD 71 alternatives. 25 direct candidates, 8 neighboring, 1 overlap with an exception.')

    # One new marker has the same start and source as an existing local
    # procedure. Its full clause starts earlier and grants no reader event.
    witness = intro.verified()
    guide = archive.trusted('intro', archive.INTRO)
    links = [(c, r) for c in guide['cases'] for r in source.additional()['rows'].values()
             if r['source'] == c['source']['hash'] and any(x['start'] == c['source']['offset'] for x in r['cues'])]
    (case, rule), = links
    unit, name = case['source'], case['id']
    citation = witness['procedures'][name]
    require(citation['unit'] == rule['unit'] and citation['citation'] == pin(unit['cue']) and citation['optical'])
    require(name not in witness['checks'] and name not in witness['reader'] and not rule['checks'])
    term, = rule['terms']
    require(rule['complete']['start'] < unit['offset'] < term['start'])
    require(term['end'] == rule['complete']['end'] == unit['offset'] + len(unit['cue']))
    require(term['pin'] == pin(unit['cue'][term['start'] - unit['offset']:]))
    require(record['observations'][archive.seal(['condition', [name, True]])] == 'passed')
    require(record['observations'][archive.seal(['missing-condition', [name, 0]])] == 'denied')
    print('PASS one exact procedure citation retained both the prior comparison and its denied prerequisite.')


def run():
    def load(pin):
        return archive.pinned(archive.BASE / ('connection-' + pin + '.json'), pin)
    matrix, record = load(archive.MATRIX), load(archive.COVERAGE)
    cases = {g.checksum(['cue-condition', b['unit'], c['marker']]): key
             for key, b in archive.book.read()['rows'].items() for c in b['conditions'] if c['role'] == 'unresolved'}
    require(len(cases) == 23 and len(set(cases.values())) == 22)
    compare(matrix, record, cases)
    boundaries(matrix, record, cases)
    clauses(matrix, record, cases)
    require(record['counts'] == dict(passed=630, denied=452, failed=0, unvisited=0, unresolved=284))
    print('PASS 1,366 archived obligations unchanged. 630 passing, 452 denied, 284 held. No writes.')


if __name__ == '__main__':
    try:
        run()
    except Exception as error:
        print('HALT', type(error).__name__, [(step.name, step.lineno) for step in traceback.extract_tb(error.__traceback__)])
        raise SystemExit(1)
