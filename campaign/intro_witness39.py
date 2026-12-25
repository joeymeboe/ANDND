"""Read-only evidence for the disposable reader and continuation host.

The owner retains the current (room writer, head) or (continuation, head)
independently. Both callbacks and every result are private to this host.
No checkpoint, clock observation or discovery comes from a player request.
"""
from hmac import compare_digest
from intro37 import Continuations, fingerprint
from room_writer import RoomWriter
from starts import fields, require


class Review:
    def __init__(self, role, current, capture):
        require(role == 'editor' and callable(current) and callable(capture))
        self.current, self.capture = current, capture

    def _anchor(self):
        held = self.current()
        require(type(held) is tuple and len(held) == 2)
        ledger, head = held
        if isinstance(ledger, Continuations):
            expected = ledger.recover(head)
        else:
            require(isinstance(ledger, RoomWriter))
            reader, grant, _ = ledger.observation(head)
            # The frozen movement endpoint stays valid for replay after
            # branching. Only the continuation head can be current there.
            require(ledger.path is None or grant['reader']['cursor'] < ledger.end)
            reply = reader.reader(grant['play'], grant['reader'], None)
            view = reply['view']
            require(reply['basis'] == reader.basis and reply['events'] == [])
            require(reply['checkpoint'] == grant['reader'] and view['play'] == grant['play'])
            expected = dict(play=grant['play'], basis=reader.basis, actor=view['actor'],
                            checkpoint=grant['reader'])
        return ledger.db._seal(['intro.observation.1', head, expected]), expected, ledger.db

    def _read(self):
        scope, expected, db = self._anchor()
        result = self.capture(expected)
        fields(result, 'paused', 'direct')
        paused, direct = result['paused'], result['direct']
        require(type(paused) is bool and type(direct) is list and len(direct) <= 5)
        require(all(map(fingerprint, direct)) and len(set(direct)) == len(direct))
        require(not paused or not direct)
        require(compare_digest(self._anchor()[0], scope))
        tickets = [db._seal(['intro.direct.1',scope,receipt]) for receipt in direct]
        return scope, dict(paused=paused, direct=tickets, permissions=[])

    def recover(self):
        return self._read()[1]

    def recheck(self, ticket):
        require(fingerprint(ticket))
        current = self.recover()
        require(any(compare_digest(ticket, item) for item in current['direct']))
        return dict(source='direct', permissions=[])

    def timing(self, role, editor, raw, group):
        """Bind the DM's cited clocks to a live checkpoint without scheduling.

        Observations are supplied separately for comparison. A discovery,
        cursor, board turn or acknowledgement never advances these clocks.
        """
        from delayed_context37 import Editor
        require(role == 'source' and isinstance(editor, Editor))
        scope, result = self._read()
        require(not result['paused'])
        reader = editor.bind(raw, role, group, scope)
        return _Clocks(self, scope, reader)


class _Clocks:
    def __init__(self, owner, scope, reader):
        self.owner, self.scope, self.reader = owner, scope, reader

    def _live(self):
        scope, result = self.owner._read()
        require(compare_digest(scope, self.scope) and not result['paused'])

    def offers(self):
        self._live()
        return self.reader.offers()

    def compare(self, ticket, clock, occurrence, observed):
        self._live()
        result = self.reader.compare(ticket, clock, occurrence, observed)
        require(result['activation'] is None and result['writer'] is None)
        require(not result['permissions'] and not result['audience'])
        return result
