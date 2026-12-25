"""Resolve source references only inside exact outcome contexts."""
from collections import defaultdict
import json
from hashlib import sha256

from roster_v2 import BASE, private, require, encode, seal

CONNECTION = '4fbcd09816e3078add87eebb5a733fb8d7bb3f7ebfddafb494022f8cb28fd8b7'
OUTCOMES = 'b61c99d728e0d29657cfc4f93a63ddffbd2870c023d846f8221223b7a4395eaa'


def read(name, head):
    private(BASE, True)
    path = BASE / (name + '.json')
    private(path)
    raw = path.read_bytes()
    require(sha256(raw).hexdigest() == head)
    return raw


class Links:
    """One-hop citation proofs. No inference about travel or narrative order."""
    def __init__(self, source, connections):
        require(type(source) is bytes and sha256(source).hexdigest() == OUTCOMES)
        book = json.loads(source)
        require(type(connections) is bytes and sha256(connections).hexdigest() == CONNECTION)
        self.basis = seal([CONNECTION, OUTCOMES, book['revision']])
        refs = json.loads(connections)
        require(refs['authority'] == 'authoring-only' and refs['permissions'] == [])
        require(refs['revision'] == book['revision'])
        self.citations = {}
        require(book['authority'] == 'authoring-only' and book['permissions'] == [])
        self.rows = {}
        self.matches = defaultdict(list)
        for kind in ('times', 'markers', 'scopes'):
            for row in book[kind]:
                key = (kind, row['id'])
                require(key not in self.rows and row['state'] == 'withheld')
                self.rows[key] = row
                context = row['context']
                for channel, name in refs['egress'].get(row['unit'], []):
                    link = refs[channel][name]
                    if not link['offsets']:
                        continue
                    left, right = link['offsets']
                    if context['start'] <= left < right <= context['end']:
                        target = refs['targets'][link['target']]
                        require(link['region'] == row['region'] and link['unit'] == row['unit'])
                        require([channel, name] in refs['ingress'][link['target']])
                        entry = dict(channel=channel, record=name, unit=link['unit'],
                                     region=link['region'], proof=link['proof'],
                                     target=link['target'], destination=target['unit'],
                                     to=target['region'], permissions=[])
                        self.citations[(channel, name)] = encode(entry)
                        self.matches[key].append((channel, name))

    def inspect(self, kind, ident, unit, channel, name):
        require(all(type(k) is str for k in (kind, ident, unit, channel, name)))
        key = kind, ident
        require(key in self.rows and (channel, name) in self.matches[key])
        row = self.rows[key]
        require(row['unit'] == unit)
        entry = json.loads(self.citations[channel, name])
        return dict(basis=self.basis, authority='reference-only', kind=kind, ident=ident,
                    proof=seal(row), citation=entry, permissions=[])

    def verify(self, record):
        require(type(record) is dict and type(record.get('citation')) is dict)
        link = record['citation']
        expected = self.inspect(record.get('kind'), record.get('ident'), link.get('unit'),
                                link.get('channel'), link.get('record'))
        require(encode(expected) == encode(record))
        return expected


def load():
    return Links(read('outcome-sources', OUTCOMES), read('connection-' + CONNECTION, CONNECTION))
