"""Verify the handoff from the source reader. No campaign details in reports."""
from copy import deepcopy
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.map_references import load, reconcile


def run():
    original = load()
    queue, counts = reconcile(*original)
    assert counts['keys'] == 536 and counts['prior_holds'] == 106
    assert len(queue) == 37 and counts['reconciled'] == 36 and counts['held'] == 70
    assert counts['multiple_figures'] == 14 and counts['one_figure'] == 23
    assert all(row['authority'] == 'review-only' for row in queue.values())
    first = next(iter(queue))
    tested = 0
    for change in (
        lambda a,s,g: s.update(revision='stale'),
        lambda a,s,g: g.update(permissions=['play']),
        lambda a,s,g: s['approvals'].append('approved'),
        lambda a,s,g: s['scopes'][0].update(model='ready'),
        lambda a,s,g: s['scopes'].pop(),
        lambda a,s,g: s['scopes'][0]['figures'].append('other'),
        lambda a,s,g: s['scopes'][0]['keys'].append('invalid'),
        lambda a,s,g: g['links'].pop(),
        lambda a,s,g: g['held'].pop(),
        lambda a,s,g: g['links'].append(g['links'][0]),
        lambda a,s,g: next(e for e in g['links'] if e['id']==first).update(destination='wrong'),
        lambda a,s,g: next(e for e in g['links'] if e['id']==first).update(kind='wrong'),
        lambda a,s,g: next(x for x in g['anchors'].values() if first in x['usedBy'])['usedBy'].remove(first),
    ):
        data = deepcopy(original)
        change(*data)
        try:
            reconcile(*data)
        except (ValueError, KeyError):
            tested += 1
        else:
            raise AssertionError('Unreviewed data accepted')
    print('PASS', tested, 'altered inputs refused. Index-only authority retained.')


if __name__ == '__main__':
    try:
        run()
    except Exception:
        raise SystemExit('Unexpected assessment. Inspect the restricted files locally.')
