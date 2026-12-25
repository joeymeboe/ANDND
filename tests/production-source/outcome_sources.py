"""Independent audit of the private review index. Emit aggregate counts only."""
import json
import sys
from collections import Counter
from hashlib import sha256
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'campaign/production-source'))
import outcome_sources as c


def main():
    result = c.assemble()
    c.seal(result)
    assert sha256(c.source.encode(result)).hexdigest() == 'b61c99d728e0d29657cfc4f93a63ddffbd2870c023d846f8221223b7a4395eaa'
    assert result['permissions'] == [] and result['authority'] == 'authoring-only'
    units, owners, layout = c.source.context(c.source.sources())
    audit, claims, regional = map(c.load, ('atlas-audit', 'atlas-claims', 'regions-v2'))
    positions = c.load('atlas-positions')['pages']

    def fragment(row, key):
        unit = units[row['unit']]
        proof = row[key]
        assert row['state'] == 'withheld' and owners[row['unit']] == row['region']
        assert unit['pin'] == proof['pin']
        value = unit['text'][proof['start']:proof['end']]
        assert sha256(value.encode()).hexdigest() == proof['digest'] and value
        return value

    clocks = {d['id']: d for d in result['times']}
    previous = {t['id']: t for t in regional['timers']}
    for d in clocks.values():
        text = fragment(d, 'evidence')
        assert text in fragment(d, 'context')
        a = d['amount']
        if a:
            cue, count, unit = text.lower().split()
            scale = {'second': 1, 'minute': 60, 'hour': 3600, 'day': 86400, 'week': 604800, 'round': 1}
            assert d['type'] == 'duration-only' and a['operator'] == cue
            assert a['ticks'] == int(count)*scale[unit.removesuffix('s')] > 0
            assert a['clock'] == ('round' if unit.startswith('round') else 'second')
            x = d['context']
            assert not c.source.disputed(layout[d['unit']], x['start'], x['end'])
        else:
            assert d['type'] != 'duration-only'
        if d['prior']:
            old = previous.pop(d['prior'])
            assert old['evidence'] == d['evidence'] and old['region'] == d['region']
            assert a['ticks'] == old['ticks']*(60 if old['clock'] == 'minute' else 1)
    assert not previous
    catalogue = {m['id']: m for m in claims['markers'] if m['kind'] in ('delayed', 'outcome')}
    obligations = {t['id']: t for t in regional['obligations']}
    cases = {q['id']: q for q in regional['tests']}
    branches = set()
    for m in result['markers']:
        assert fragment(m, 'evidence') in fragment(m, 'context')
        original = catalogue.pop(m['id'])
        assert positions[m['unit']]['spans'][m['position']]['offset'] == original['offset']
        assert obligations.pop(m['marker'])['evidence'] == m['evidence']
        assert m['times'] == [k for k, t in clocks.items() if m['id'] in t['markers']]
        if m['binding']:
            ref = m['binding']
            q = cases[ref['decision']]
            assert q['record'] == ref['record'] and len(q['checks']) == 1
            assert q['checks'][0]['kind'] == 'save' and q['unit'] == m['unit']
            assert original['related'] == [q['id']]
            assert q['evidence']['end'] <= original['offset']
            assert m['kind'] == 'outcome' and m['direction'] in ('pass', 'fail')
            branches.add((q['id'], m['direction']))
    assert not obligations and not catalogue
    scopes = {c.source.seal(v): v for v in audit['outcomes']}
    for row in result['scopes']:
        text = fragment(row, 'context')
        original = scopes.pop(row['evidence'])
        assert original['permission'] == 'withheld' and original['hash'] == sha256(text.encode()).hexdigest()
        assert len(row['families']) == len(original['offsets']) > 0
        assert {'scope', 'audience', 'continuation'} <= set(row['questions'])
        assert ('predicate' in row['questions']) == bool(row['branches'])
        assert ('clock' in row['questions']) == bool(row['times'])
        assert all(clocks[t]['unit'] == row['unit'] for t in row['times'])
    assert not scopes
    local = result['local']
    assert clocks[local['cost']]['amount']['ticks'] == local['ticks']*60
    assert len(clocks) == 144 and len(branches) == 15 and len(result['scopes']) == 60
    print(json.dumps(dict(timing=len(clocks), prior=len(regional['timers']),
                          classes=Counter(x['type'] for x in clocks.values()),
                          domains=Counter(x['amount']['clock'] for x in clocks.values() if x['amount']),
                          markers=Counter(x['kind'] for x in result['markers']),
                          linkedDelays=sum(x['kind']=='delayed' and bool(x['times']) for x in result['markers']),
                          comparisons=len(branches), saves=len({q for q, _ in branches}), scopes=len(result['scopes']),
                          linkedClocks=sum(bool(x['times']) for x in result['scopes']),
                          linkedConditions=sum(bool(x['branches']) for x in result['scopes']),
                          multipleFamilies=sum(len(set(x['families'])) > 1 for x in result['scopes']),
                          permissions=0), sort_keys=True))


if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        point = exc.__traceback__
        while point.tb_next:
            point = point.tb_next
        raise SystemExit('Outcome index audit stopped at line '+str(point.tb_lineno)) from None
