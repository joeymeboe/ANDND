"""Reconcile authoring references with the map survey. No play permissions."""
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[1] / 'private' / 'campaigns'
PINS = {
    'atlas': '2be6146d6e49b88d3716c9034bb6bd3f4fe2e8456a53b06fad27fa84f334868b',
    'scope': 'c07bcad6949682da81aaebf1f9f95e98afcff5c05be66c406a71a00cb7332747',
    'identity': 'f8263ab58c424f1e4b10176db86a340faba5a84d6c0ccef4465c4515fa24c971',
}
KINDS = {'location', 'crypt', 'plan-key', 'overland'}


def require(ok):
    if not ok:
        raise ValueError('Map evidence does not match the reviewed inputs')


def load():
    def read(path, name):
        require(not path.is_symlink() and path.resolve().is_relative_to(SOURCE.resolve()))
        raw = path.read_bytes()
        require(sha256(raw).hexdigest() == PINS[name])
        return json.loads(raw)
    atlas = read(SOURCE / 'production-source/atlas.json', 'atlas')
    scope = read(SOURCE / 'production-maps' / ('survey-groups-' + atlas['revision'] + '.json'), 'scope')
    graph = read(SOURCE / 'production-source/optical-v1/identities.json', 'identity')
    return atlas, scope, graph


def reconcile(atlas, scope, graph):
    """Return the per-reference review queue in memory. Export counts only."""
    require(scope['revision'] == atlas['revision'] == graph['revision'])
    require(scope['source'] == PINS['atlas'] and atlas['authority'] == 'authoring-only')
    require(scope['authority'] == 'review-only' and scope['approvals'] == [])
    require(graph['purpose'] == 'index-only' and graph['permissions'] == [])
    scopes, seats, old_holds = {}, {}, {}
    for group in scope['regions']:
        require(group['approved'] is False)
        for number in group['scopes']:
            require(number not in scopes)
            scopes[number] = group['id']
        for ref in group['withheld']:
            require(ref not in old_holds)
            old_holds[ref] = group['id']
    leads = {r['id'] for r in scope['leads']}
    for row in scope['scopes']:
        require(scopes.pop(row['id']) == row['region'])
        require(row['authority'] == 'review-only' and row['model'] is None)
        require(row['figures'] and set(row['figures']) <= leads)
        for label in row['keys']:
            require(label not in seats)
            seats[label] = row
    require(not scopes)
    anchors, expected = graph['anchors'], {}
    for name, target in atlas['targets'].items():
        if target['kind'] not in KINDS:
            continue
        kind, label = name.split('/', 1)
        code = 'anchor-' + sha256(('identity-v1|anchor|' + name).encode()).hexdigest()
        node = anchors[code]
        require(target['unit'] == node['unit'] and kind == node['kind'] == target['kind'])
        expected[code] = seats.pop(label)
    require(not seats and set(expected) == {k for k,x in anchors.items() if x['kind'] in KINDS})
    edges = {r['id']: r for r in atlas['edges']}
    require(len(edges) == len(atlas['edges']))
    queue, reverse = {}, defaultdict(list)
    counts = Counter(keys=len(expected), scopes=len(scope['scopes']), prior_holds=len(old_holds))
    for edge in graph['links']:
        ref, dest = edge['id'], edge['target']
        previous, node = edges.pop(ref), anchors[dest]
        require(edge['source'] == previous['unit'] and node['unit'] == edge['destination'])
        require(node['kind'] == edge['kind'])
        reverse[dest].append(ref)
        if edge['state'] != 'optical':
            require(ref not in old_holds)
            continue
        require(previous['state'] == 'withheld' and previous['reason'] == 'glyph')
        target = expected[dest]
        origin = old_holds.pop(ref, None)
        figures = tuple(target['figures'])
        queue[ref] = dict(source=origin, scope=target['id'], candidates=figures,
                          authority='review-only')
        counts['outside_prior_groups' if origin is None else 'reconciled'] += 1
        counts['one_figure' if len(figures) == 1 else 'multiple_figures'] += 1
    for entry in graph['held']:
        ref = entry['id']
        previous = edges.pop(ref)
        require(previous['state'] == 'withheld' and previous['unit'] == entry['unit'])
        if ref in old_holds:
            del old_holds[ref]
            counts['held'] += 1
    require(not edges and not old_holds)
    for code, node in anchors.items():
        require(sorted(reverse[code]) == sorted(node['usedBy']))
    require(counts['prior_holds'] == counts['reconciled'] + counts['held'])
    counts['target_scopes'] = len({x['scope'] for x in queue.values()})
    return queue, dict(counts)


if __name__ == '__main__':
    try:
        _, totals = reconcile(*load())
    except (ValueError, TypeError, KeyError, OSError):
        raise SystemExit('Source review required. No map permissions changed.')
    print('PASS', json.dumps(totals, sort_keys=True))
    print('Authoring references only. Zero geometry approvals or travel grants.')
