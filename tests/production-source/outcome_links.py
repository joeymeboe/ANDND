"""Reverse every candidate citation and keep unrelated facts separate."""
from pathlib import Path
from collections import Counter, defaultdict
import json
import sys
sys.path[:0] = [str(Path(__file__).resolve().parents[2] / 'campaign/production-source'),
                str(Path(__file__).resolve().parents[2])]
import outcome_links as o


def main():
    stats = Counter()
    def deny(fn):
        try:
            fn()
        except ValueError:
            stats['refusals'] += 1
            return
        raise AssertionError()
    host = o.load()
    raw = o.read('connection-' + o.CONNECTION, o.CONNECTION)
    source = o.read('outcome-sources', o.OUTCOMES)
    deny(lambda: o.Links(source + b' ', raw))
    deny(lambda: o.Links(source, raw + b' '))
    ref = json.loads(raw)
    expected = defaultdict(set)
    for target, group in ref['ingress'].items():
        for channel, name in group:
            row = ref[channel][name]
            assert row['target'] == target
            if not row['offsets']:
                continue
            left, right = row['offsets']
            for key, entry in host.rows.items():
                text = entry['context']
                if row['unit'] == entry['unit'] and text['start'] <= left < right <= text['end']:
                    expected[key].add((channel, name))
    assert len(host.rows) == 268
    for key, owner in host.rows.items():
        claims = host.matches.get(key, [])
        assert len(claims) == len(expected[key]) and set(claims) == expected[key]
        if not claims:
            stats['withoutDirectReference'] += 1
            deny(lambda: host.inspect(*key, owner['unit'], 'original', 'missing'))
            continue
        stats['withDirectReference'] += 1
        for channel, name in claims:
            result = host.inspect(*key, owner['unit'], channel, name)
            assert host.verify(result) == result and result['permissions'] == []
            link = result['citation']
            assert link['unit'] == owner['unit'] and not link['permissions']
            stats['references'] += 1
            if link['destination'] != link['unit']:
                stats['crossPage'] += 1
            if link['to'] != link['region']:
                stats['crossRegion'] += 1
            deny(lambda: host.inspect(*key, 'different', channel, name))
            for bad in [dict(result, permissions=['go']), dict(result, proof='0'*64),
                        dict(result, ident='other'), dict(result, authority='play'),
                        dict(result, citation=dict(link, destination='other'))]:
                deny(lambda: host.verify(bad))
    assert stats['crossRegion'] > 0
    print(json.dumps(dict(stats, contexts=len(host.rows), permissions=0), sort_keys=True))


if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        trace=e.__traceback__
        while trace.tb_next:
            trace=trace.tb_next
        raise SystemExit('Reference verification stopped at line '+str(trace.tb_lineno)) from None
