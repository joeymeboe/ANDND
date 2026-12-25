"""Bind the two isolated local comparisons to the actual direction ledger.

Only aggregate totals can leave this process. Neither the fixed graph nor a
matching place spelling creates travel authority across study boundaries.
"""
from collections import Counter
from pathlib import Path
import json
import subprocess
import sys
import traceback

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'campaign/production-source'), str(ROOT)]
import connection_join35 as join
from atlas import g, require


def comparison():
    book = join.S.Review()
    data = join.verified()
    require(join.DIGEST == 'b9d98367d2e7ec1044da4c15d3e2586ba7b37497ed5c9e78134962489ece51ac')
    require(data['shared'] == data['permissions'] == [] and data['authority'] == 'comparison-only')
    graph = join.Review(data['revision'], data['scene'], book.revision)
    prior = join.C.verified()
    require(prior['revision'] == data['revision'] and prior['permissions'] == [])
    source = join.S.load(join.S.ROUTES, data['revision'])
    addresses = book.citations['rows']
    require(len(addresses) == len(prior['rows']) == 144)
    original = {}
    holds = Counter()
    for name, edge in source['links'].items():
        for inverse in (False, True):
            origin, destination = (edge['b'], edge['a']) if inverse else (edge['a'], edge['b'])
            ident = join.S.seal(['hypothesis', [name, inverse]])
            key = join.S.seal([join.S.ROUTES, name, origin, destination])
            record = prior['rows'][key]
            require(addresses[ident]['status'] == record['status'] and not addresses[ident]['permissions'])
            if key in data['excluded']:
                x = data['excluded'][key]
                require(x['proof'] == g.checksum(record) and x['opposite'] == record['reverse'])
                require(not x['permissions'] and not edge['control'] and not record['observed'])
                holds[x['reason']] += 1
                continue
            require(record['observed'] and edge['control'])
            key = (edge['control']['route'], source['places'][origin]['staged'],
                   source['places'][destination]['staged'])
            require(key not in original)
            original[key] = record['status']
    require(holds == {'inferred': 108, 'external-seam': 4} and len(original) == 32)

    payload = []
    remaining = set(data['directions'])
    for area in (book.intro, book.area):
        scope = area['digest']
        def resolve(kind, local):
            return book.inspect(scope, kind, local)['identity']
        expected = []
        for edge in area['routes']:
            for first, last in (('from', 'to'), ('to', 'from')):
                left, right = edge[first], edge[last]
                label = (edge['id'], left, right)
                if area is book.intro:
                    status = original.pop(label)
                else:
                    require(label in book.directions)
                    status = 'isolated-study'
                args = [resolve('routes', edge['id']), resolve('places', left), resolve('places', right)]
                token = g.checksum([join.INPUTS, scope, *args])
                remaining.remove(token)
                verdict = graph.compare('editor', scope, *args, sorted(resolve('facts', q) for q in edge.get('needs', ())))
                require(verdict['status'] == status and verdict['permissions'] == [])
                require(verdict['distance'] is None and verdict['eligibility'] is None)
                require(data['directions'][verdict['opposite']]['reverse'] == token)
                expected.append(dict(id=edge['id'], **{'from': left}, to=right, permitted=True,
                                     needs=sorted(edge.get('needs', [])), seconds=None, fare=None))
        payload.append(dict(area=area, reference=dict(digest=scope, rows=expected)))
    require(not remaining and not original)
    return payload


def main():
    studies = comparison()
    result = subprocess.run(['node', str(ROOT / 'tests/production-return37-local.cjs')],
                            input=json.dumps(studies), capture_output=True, text=True,
                            cwd=ROOT, timeout=60)
    require(result.returncode == 0 and not result.stderr)
    counts = json.loads(result.stdout)
    require(counts == {'isolated': 2, 'traces': 4, 'directions': 42, 'steps': 84,
                       'portable': 4, 'foreign': 12})
    print('PASS', join.DIGEST, 'two scoped studies, 42 reader directions with two leads, 84 local transfers.')
    print('PASS four portable reopens, 12 wrong-study or altered ownership checks refused.')
    print('HOLD 144 original directions remain hypothetical. 32 overlap the introductory reader, 108 inferred and 4 external directions remain excluded. Ten other observations are local only.')
    print('HOLD zero campaign crossings. No shared destination, landing, cost, witness or travel grants.')


if __name__ == '__main__':
    try:
        main()
    except Exception as err:
        print('HALT', type(err).__name__, [(x.name, x.lineno) for x in traceback.extract_tb(err.__traceback__)])
        raise SystemExit(1)
