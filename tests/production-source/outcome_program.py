"""Independent source and membership reconciliation. Aggregate output only."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[2]/'campaign/production-source'))
import outcome_program as p


def run():
    data = p.build()
    assert p.publish(data) == 'da32bcdc43c4e85b7aa7c9a9184b7135a66c02ecec271cdf55e13cfe74b5648c'
    source, pins = p.inputs()
    by = {r['id']: r for r in source}
    keys = {k: r['kind']+'-'+sha256(f"identity-v1|{r['kind']}|{k}".encode()).hexdigest()
            for k,r in by.items()}
    catalog = data['records']
    assert data['authority'] == 'explicit-review-only' and data['permissions'] == []
    assert not any(row['kind'] == 'route' for row in catalog.values())
    contexts = set()
    for original in source:
        name = keys[original['id']]
        if original['basis'] != 'explicit' or original['kind'] in ('feature', 'map', 'overview'):
            assert name not in catalog
            continue
        row = catalog[name]
        assert row['source'] == p.seal(original)
        assert row['refs'] == [keys[x] for x in original['refs']]
        for key in row['refs']:
            assert key in catalog
            assert name in pins['identities']['records']['entries'][key]['usedBy']
        assert len(row['context']) == len(original['evidence'])
        for unit, (_, branches, causes, durations) in zip(original['evidence'], row['context']):
            contexts.add(unit)
            assert branches == sum(r['unit']==unit for r in pins['branchbook']['rows'].values())
            assert causes == sum(pins['conditions']['contexts'][r['context']]['unit'] == unit
                                 for r in pins['conditions']['rows'].values())
            assert durations == sum(q['unit']==unit and q['id'] not in pins['timing']['held']
                                    for q in pins['outcome-sources']['times'])
        places = [x for x in pins['assignments']['associations'].values() if x['id'] == name]
        assert sorted(q['proof'] for q in row['assignments']) == sorted(map(p.seal, places))
    members = {keys[q['data']['subject']] for q in source
               if q['kind']=='relation' and q['basis']=='explicit' and q['data'].get('membership')}
    assert members == {r['subject'] for r in data['memberships']}
    assert not members.intersection(k for k,r in catalog.items() if 'advancesAimsOf' in r['terms'])
    assert all(set(row['terms'].get('participants', [])) <= set(row['refs']) for row in catalog.values())
    assert len(data['quest']['choices']) == 2
    assert len(catalog) + sum(data['held'].values()) == len(source)
    print('PASS',json.dumps(dict(sources=len(source), selected=len(catalog), held=data['held'],
        kinds=Counter(q['kind'] for q in catalog.values()),contexts=len(contexts),
        assignments=sum(len(q['assignments']) for q in catalog.values()),
        links=sum(len(q['refs']) for q in catalog.values()),permissions=0), sort_keys=True))


if __name__=='__main__':
    try:
        run()
    except Exception as e:
        tb=e.__traceback__
        while tb.tb_next:
            tb=tb.tb_next
        raise SystemExit('Program verification stopped at line '+str(tb.tb_lineno)) from None
