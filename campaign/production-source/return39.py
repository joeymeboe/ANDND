"""Read-only comparison of regional decision evidence with the #25 archive.

The reviewer owns the current head. A proposed observation cannot set that
head, change a prerequisite, or turn a hypothetical reading into a game event.
"""
from collections import Counter, defaultdict
from copy import deepcopy
import re

from atlas import g, require
import connection_obligations as ledger
import decision_context37 as decisions
import seam_review_cases as archive
import source_register38 as source


def _read(pin):
    return archive.pinned(archive.BASE / ('connection-' + pin + '.json'), pin)


def _archive(revision):
    matrix, record = _read(archive.MATRIX), _read(archive.COVERAGE)
    require(record['basis'] == archive.MATRIX and record['revision'] == matrix['revision'] == revision)
    require(record['authority'] == matrix['authority'] == 'authoring-only')
    require(record['permissions'] == matrix['permissions'] == [])
    # This checks the expected guards, original threshold, omission of each
    # prerequisite and exact branch independently of the later source review.
    require(ledger.seal(ledger.compile_index()) == archive.MATRIX)
    rows, observations = matrix['rows'], record['observations']
    require(rows.keys() == observations.keys() and Counter(observations.values()) == Counter(record['counts']))
    by_case = defaultdict(list)
    for key, row in rows.items():
        state = observations[key]
        require((state == 'unresolved') == (row['gap'] is not None))
        if row['kind'] not in ('verdict', 'opt-out', 'missing-term'):
            continue
        case = row['expect']['via']
        require(case == row['key'][0] and state == ledger.disposition(row, row['expect']))
        by_case[case].append([key, state, g.checksum(row)])
    return rows, by_case


def _scope(rule, check, marker):
    """Match a whole check to the exact conjunction term or consequence."""
    require(rule['source'] == check['evidence']['pin'] and marker['unit'] == check['unit'] == rule['unit'])
    require(marker['related'] == rule['checks'] == [check['id']] and not rule['links'] and not rule['permissions'])
    cue, = rule['cues']
    require(cue['start'] == marker['offset'] and cue['end'] == marker['end'])
    parts = [*rule['terms'], rule['consequence']]
    whole = rule['complete']
    require(marker['span'][0] <= whole['start'] < whole['end'] <= marker['span'][1])
    require(all(whole['start'] <= p['start'] < p['end'] <= whole['end'] and not p['missing']
                for p in [cue, *parts]))
    require(all(a['end'] <= b['start'] for a, b in zip(parts, parts[1:])))
    require(parts[1]['start'] <= check['offset'] < check['end'] <= parts[1]['end'])
    if rule['mode'] == 'all':
        require(len(parts) == 3 and rule['operators'] == [marker['mode']] == ['alternative'])
        return 'conjunction'
    require(len(parts) == 2 and rule['mode'] == marker['mode'] == 'positive')
    return 'consequent'


def _index(revision, by_case, groups):
    book = archive.book.read()
    checks = archive.trusted('regions-v2', archive.book.REGIONS)
    claims = archive.trusted('atlas-claims', archive.P.CLAIMS)
    bundle, predicates = archive.D.B.verified(), archive.P.verified()
    cuts, joined = decisions.verified(), decisions.join()
    clauses = decisions.R.T.verified()
    require(all(d['revision'] == revision and not d['permissions']
                for d in [book, claims, predicates, bundle, clauses, cuts]))
    require(cuts['authority'] == clauses['authority'] == 'comparison-only')
    tests = {r['id']: r for r in checks['tests']}
    markers = {r['id']: r for r in claims['markers']}
    entries = {r['id']: (int(number), r) for number, group in bundle['groups'].items()
               for r in group['records']}
    previous = archive.located(bundle, archive.D.verified(), markers, predicates,
                               archive.wrapped.verified(), archive.headings.verified())
    original = {i: r for r in predicates['added'].values() for i in r['ids']}
    scoped = {k: r for r in clauses['rows'].values() for k in r['prior']}
    regions = defaultdict(list)
    pending, used = set(), set()
    for case, record in book['rows'].items():
        ids = [c['marker'] for c in record['conditions'] if c['role'] == 'unresolved']
        if not ids:
            continue
        check = tests[case]
        keys = sorted(g.checksum(['cue-condition', check['unit'], i]) for i in ids)
        require(len(ids) == len(record['conditions']) and used.isdisjoint(keys))
        used.update(keys)
        group = entries[keys[0]][0]
        issues = groups[str(group)]['issues']
        for key in keys:
            number, entry = entries[key]
            require(number == group and entry['kind'] == 'cue-condition' and entry['role'] == 'story')
            require(entry['unit'] == check['unit'])
            if entry['state'] == 'withheld':
                issue = issues[key]
                require(issue['source'] == entry['source'] and issue['state'] == 'withheld' and not issue['permissions'])
                require(bool(issue['decision']) == (key in cuts['rows']))
                if key in cuts['rows']:
                    require(issue['decision'] == g.checksum([decisions.DIGEST, joined[case]]))
            else:
                require(entry['state'] == 'comparison' and ids[0] in original and key not in issues)
        obligations = sorted(by_case[case])
        require(obligations)
        rule = None
        if case in joined:
            link = joined[case]
            require(link['group'] == group and link['entries'] == keys and link['obligations'] == obligations)
            require(not link['permissions'])
            reader, lane = 'decision', link['lane']
        else:
            i, = ids
            key, = keys
            if key in cuts['held']:
                held = cuts['held'][key]
                require(held['check'] == case and held['basis'] == g.checksum([record, check]))
                require(held['eligibility'] is None and not held['permissions'])
                pending.add(key)
                continue
            if key in scoped:
                rule = scoped[key]
                require(rule['group'] == group and list(rule['prior']) == keys)
                reader, lane = 'clause', _scope(rule, check, markers[i])
            else:
                rule = original[i] if i in original else previous[i][2]
                require(entries[key][1]['source'] == g.checksum([markers[i], original.get(i)]))
                reader = 'predicate' if i in original else 'edition'
                lane = archive.context_role(rule, check, markers[i])
                if rule['directive']:
                    lane = 'directive'
                elif lane == 'result':
                    lane = 'consequent'
        regions[group].append((reader, keys, lane, rule, obligations))
    require(pending == cuts['held'].keys() and len(used) == 23 and len(pending) == 5)
    return regions


class Review:
    """Bind an authenticated, restricted source export to one reviewer head."""
    def __init__(self, revision):
        self._rows, by_case = _archive(revision)
        self._register = source.current(revision)['groups']
        self._groups = _index(revision, by_case, self._register)
        self._revision = revision
        self._editor = decisions.R.Editor(revision)
        self._decisions = decisions.Source(revision)

    def bind(self, raw, role, group, latest):
        require(type(role) is str and role == 'source' and type(group) is int and callable(latest))
        head = latest()
        require(type(head) is str and re.fullmatch('[0-9a-f]{64}', head))
        view = self._editor.restore(raw, role, group)
        require(view['authority'] == 'reference-only' and not view['permissions'])
        address = [decisions.R.J.E.B.BUNDLE, self._revision, role, group]
        backing = self._register[str(group)]
        require(backing['parent'] == g.checksum(view) and backing['address'] == address
                and backing['edition'] == source.LATEST)
        version = g.checksum(['continuity.39', archive.MATRIX, archive.COVERAGE, decisions.DIGEST,
                              source.LATEST, address, backing['parent'], head])
        decisions_view = self._decisions.bind(raw, role, group)
        clauses = self._editor.bind(raw, role, group)
        choices = {}
        for reader, keys, lane, rule, obligations in self._groups.get(group, []):
            tokens = [g.checksum([*address, key]) for key in keys]
            if reader == 'predicate':
                # The original predicate is already in the source register.
                # Only withheld issues receive a later editor ticket.
                prompt = dict(entries=tokens, terms=[rule['terms'][0]['pin']], permissions=[])
                evaluate = _predicate(rule)
            elif reader == 'edition':
                editor, prompt = self._editor.condition(raw, role, group, tokens[0])
                evaluate = editor.decide
            else:
                editor = decisions_view if reader == 'decision' else clauses
                prompt, = [t for t in editor.offers() if t['entries'] == tokens]
                evaluate = editor.compare
            require(prompt['entries'] == tokens and not prompt['permissions'])
            proof = g.checksum([version, reader, lane, prompt, obligations])
            ticket = dict(proof=proof, lane=lane, terms=[g.checksum([proof, k]) for k in prompt['terms']],
                          permissions=[])
            samples = {}
            for key, state, _ in obligations:
                row = self._rows[key]
                # Preserve the earlier Supplement.observed() receipt format.
                sample = dict(observation=key, permissions=[],
                              proof=ledger.seal([archive.COVERAGE, key, row, state]))
                samples[key] = (sample, row, state)
            require(proof not in choices)
            choices[proof] = (ticket, samples, evaluate, prompt)
        require(len(decisions_view.offers()) == sum(r[0] == 'decision' for r in self._groups.get(group, [])))
        return Comparison(head, latest, choices)


def _predicate(rule):
    def evaluate(_, facts):
        status, _ = archive.P.evaluate(rule, facts)
        return dict(status=status, permissions=[])
    return evaluate


class Comparison:
    def __init__(self, head, latest, choices):
        self._head = head
        self._latest = latest
        self._choices = choices

    def _check(self):
        head = self._latest()
        require(type(head) is str and head == self._head)

    def _lookup(self, ticket):
        self._check()
        require(type(ticket) is dict and type(ticket.get('proof')) is str and ticket['proof'] in self._choices)
        choice = self._choices[ticket['proof']]
        require(g.encode(ticket) == g.encode(choice[0]))
        return choice

    def offers(self):
        self._check()
        return deepcopy([row[0] for row in self._choices.values()])

    def observations(self, ticket):
        _, samples, _, _ = self._lookup(ticket)
        return deepcopy([row[0] for row in samples.values()])

    def compare(self, ticket, observation, facts):
        original, samples, evaluate, prompt = self._lookup(ticket)
        require(type(observation) is dict and type(observation.get('observation')) is str
                and observation['observation'] in samples)
        sample, row, disposition = samples[observation['observation']]
        require(g.encode(observation) == g.encode(sample))
        require(type(facts) is dict and set(facts) == set(original['terms']))
        values = [facts[key] for key in original['terms']]
        require(all(v is None or type(v) is bool for v in values))
        reading = evaluate(prompt, dict(zip(prompt['terms'], values, strict=True)))
        require(reading['permissions'] == [])
        status = reading['status']
        # A successful withdrawal is a passing test without a roll. Even a
        # real archived roll cannot be reused at a different difficulty.
        if row['kind'] == 'missing-term':
            history = 'denied'
        elif row['kind'] == 'opt-out':
            history = 'withdrawn'
        else:
            history = 'passed-check' if row['key'][-1] else 'failed-check'
        reference = None
        if row['kind'] == 'verdict' and status in ('inspect', 'base-reference'):
            reference = g.checksum([original, sample, row['expect'], reading])
        return dict(history=history, disposition=disposition, status=status, reference=reference,
                    receipt=g.checksum([original, sample, values, reading, reference]),
                    permissions=[], activation=None, eligibility=None, decision=None, effect=None,
                    writer=None, ending=None)
