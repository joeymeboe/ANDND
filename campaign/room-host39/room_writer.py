"""Owner-only storage for the two fixed, offline room rehearsals.

The editor supplies a protected StartReader and retains the acknowledged
anchor independently. Only the host that verified the selection can submit a
packet. No panel, network client or saved game may call this adapter.
"""
from copy import deepcopy
from hmac import compare_digest
import json

from connection_start import resume
from intro37 import Continuations, fingerprint
from starts import fields, hash_of, require, wire


# Existing comparison pins from the start, movement and continuation owners.
BASIS = 'b080b1d17e2e39c73e8eb11189f8b233a131536c08c6e4df03592d5e47f0cda8'
POLICY = '421ab34d7660f646df7aae5c6562e41a8e14e58d5db88141ae52350925316366'
CHAINS = 'b71f46c4d9fd8d7af96c18ad2bd74d7680f17ffabb7f8291b8265bf5d4636768'
OPENINGS = ('de46b4e1624e4672d36e976af52e173a06c25049d9c20938bf8255944e0b2833',
            '5ef37e1a7c064d96d85e81471884b7be417eacf7f0dc7a6f7b95bcd6345c69d9')


class RoomWriter:
    """One cursor per fixture. Choose full order or a frozen handoff at setup."""

    def __init__(self, reader, order, chains, *, continuation=None):
        require((reader.campaign, reader.writer, reader.revision) == ('trial', 'reader', 'fixture'))
        require(reader.basis == BASIS and hash_of(reader.policy) == POLICY)
        require(type(order) is int and order in (0, 1) and hash_of(chains) == CHAINS)
        self.order = order
        self.play = 'ab'[order] * 24
        self.reader = reader
        self.db = reader.db
        self.chain = tuple(chains[order])
        self.path = deepcopy(continuation)
        self.end = len(self.chain)
        if continuation is not None:
            require(hash_of(self.path) == OPENINGS[order])
            self.end = self.path['leg']
            require(self.path['movement'] == self.chain[self.end - 1])

    def create(self):
        """Once per disposable database, before creating either slot."""
        self.db.db.execute('CREATE TABLE room_trials('
                           'play TEXT PRIMARY KEY, head TEXT NOT NULL, body TEXT NOT NULL)')

    def _seal(self, body):
        return self.db._seal(['room-trial.1', BASIS, self.play, self.end, body])

    def _verify(self, body):
        grant = body['grant']
        require(grant['play'] == self.play)
        _, view, _ = resume(self.reader, grant, body['anchor'])
        require(not view['discoveries'] and not view['pending'])
        require(view['cursor'] == grant['reader']['cursor'] <= self.end)
        require(view['complete'] == (view['cursor'] == len(self.chain)))
        return view['cursor']

    def begin(self, slot):
        """Install only a successfully admitted fresh or inherited opening."""
        fields(slot, 'grant', 'anchor')
        body = dict(deepcopy(slot), last=None)
        def insert():
            require(self._verify(body) == 0)
            origin = self.db._load(self.play, body['grant']['setup'])['origin']
            require(origin['mode'] == ('new', 'inherit')[self.order])
            head = self._seal(body)
            row = self.db.db.execute('INSERT INTO room_trials VALUES(?,?,?) '
                                     'ON CONFLICT(play) DO NOTHING', (self.play, head, wire(body)))
            require(row.rowcount == 1)
            return head
        return self.db._transaction(insert)

    def _read(self):
        row = self.db.db.execute('SELECT head,body FROM room_trials WHERE play=?',
                                 (self.play,)).fetchone()
        require(row is not None)
        head, raw = row
        body = json.loads(raw)
        fields(body, 'grant', 'anchor', 'last')
        require(wire(body) == raw and fingerprint(head) and compare_digest(head, self._seal(body)))
        return head, body, self._verify(body)

    def current(self, expected):
        head, body, cursor = self._read()
        require(fingerprint(expected) and compare_digest(head, expected) and cursor < self.end)
        return dict(order=self.order, anchor=head, checkpoint=body['grant']['reader'])

    def observation(self, expected):
        """Host-only comparison of an arrival, including a frozen endpoint."""
        head, body, cursor = self._read()
        require(fingerprint(expected) and compare_digest(head, expected) and cursor > 0)
        return self.reader, body['grant'], body['anchor']

    def publish(self, packet):
        """Commit an exact reviewed transfer or recover its immediately lost reply."""
        packet = deepcopy(packet)
        fields(packet, 'order', 'anchor', 'checkpoint', 'expected', 'movement', 'previous', 'entry')
        fields(packet['expected'], 'key', 'cursor')
        require(type(packet['order']) is int and packet['order'] == self.order)
        require(all(fingerprint(packet[k]) for k in ('anchor', 'movement', 'previous', 'entry')))
        stamp = hash_of(packet)
        def commit():
            head, body, cursor = self._read()
            if body['last'] == stamp:
                return head
            require(compare_digest(packet['anchor'], head) and cursor < self.end)
            grant = body['grant']
            require(wire(packet['checkpoint']) == wire(grant['reader']))
            require(packet['movement'] == self.chain[cursor])
            require(packet['expected']['key'] == hash_of([BASIS, self.play, cursor+1, packet['previous']]))
            candidate, view, anchor = resume(self.reader, grant, body['anchor'], action={'next':cursor+1})
            require(candidate['setup'] == grant['setup'] and not view['discoveries'] and not view['pending'])
            require(view['cursor'] == cursor+1 and wire(candidate['reader']) == wire(packet['expected']))
            if cursor+1 == self.end and self.path is not None:
                require(packet['entry'] == self.path['entry'])
            updated = dict(grant=candidate, anchor=anchor, last=stamp)
            new = self._seal(updated)
            row = self.db.db.execute('UPDATE room_trials SET head=?,body=? WHERE play=? AND head=?',
                                     (new, wire(updated), self.play, head))
            require(row.rowcount == 1)
            return new
        return self.db._transaction(commit)

    def continuation(self, expected):
        """Return the protected comparison only at the matching frozen arrival."""
        head, body, cursor = self._read()
        require(fingerprint(expected) and compare_digest(head, expected))
        require(self.path is not None and cursor == self.end)
        return Continuations(self.reader, body['grant'], body['anchor'], self.path,
                             comparison=OPENINGS[self.order])
