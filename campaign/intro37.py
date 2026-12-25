"""Private, offline continuation receipts for the introductory review.

The caller owns the approved comparison traces, the last trusted host
position and the writer database. A client supplies none of those inputs.
The original movement reader stops at the handoff. This comparison ledger
never advances a physical position, signs a movement or issues a reveal.
"""
from hmac import compare_digest
import json
import re

from connection_start import resume
from starts import fields, hash_of, require, wire


def fingerprint(value):
    return type(value) is str and re.fullmatch('[0-9a-f]{64}', value) is not None


class Continuations:
    """One branch per disposable host play, with atomic commit and exact retry.

    Open one of the protected trial starts and pass its independently held
    grant and anchor here. The approved opening includes two signed-game
    replays for comparison. On restart retain the latest returned head in
    the trusted caller. A missing continuation can never silently re-open.
    """

    def __init__(self, source, grant, position, approved, *, comparison):
        require((source.campaign, source.writer, source.revision) == ('trial','reader','fixture'))
        fields(approved, 'leg','entry','movement','traces')
        require(fingerprint(comparison) and compare_digest(hash_of(approved),comparison))
        require(fingerprint(approved['entry']) and fingerprint(approved['movement']))
        self.db = source.db
        self.play = grant['play']
        _, view, actual = resume(source, grant, position)
        self.setup = grant['setup']
        require(actual == position and not view['pending'] and not view['complete'])
        require(view['cursor'] == approved['leg'] and view['discoveries'] == {})
        require(len(approved['traces']) == 2)
        paths = []
        for trace in approved['traces']:
            fields(trace, 'rows', 'result')
            require(fingerprint(trace['result']))
            rows = trace['rows']
            require(type(rows) is list and 5 <= len(rows) <= 4096)
            for row in rows:
                fields(row, 'kind','actor','stamp')
                require(row['actor'] in ('hero','ally') and fingerprint(row['stamp']))
                require(row['kind'] in ('entry','board','walking','initiative','reaction',
                                        'return','story','review','cancel','finished'))
            kinds = [r['kind'] for r in rows]
            require(kinds[0]=='entry' and rows[0]['actor']==view['actor'])
            require(kinds[-4:]==['review','cancel','review','finished'])
            require(kinds.count('entry')==1 and kinds.count('finished')==1)
            require(len({r['stamp'] for r in rows}) == len(rows))
            paths.append(rows)
        require(paths[0][0]==paths[1][0] and paths[0][1]!=paths[1][1])
        # Take immutable copies. No subsequent caller edits can redirect
        # a valid play to a different branch under the same binding.
        self.paths = tuple(tuple(wire(row) for row in rows) for rows in paths)
        self.binding = hash_of(['intro.review.1', source.basis, position, self.play, approved])

    @staticmethod
    def create(source):
        require((source.campaign, source.writer, source.revision) == ('trial','reader','fixture'))
        source.db.db.execute('CREATE TABLE intro_reviews('
                             'play TEXT PRIMARY KEY, head TEXT NOT NULL, body TEXT NOT NULL)')

    def _head(self, state):
        return self.db._seal(['intro.review.1', self.binding, state])

    def _read(self):
        require(self.db._load(self.play,self.setup)['phase']=='active')
        row = self.db.db.execute('SELECT head,body FROM intro_reviews WHERE play=?',
                                 (self.play,)).fetchone()
        require(row is not None)
        head, raw = row
        state = json.loads(raw)
        fields(state, 'branch','cursor','previous')
        require(raw==wire(state) and fingerprint(head) and compare_digest(head,self._head(state)))
        return head,state

    def begin(self):
        def insert():
            require(self.db._load(self.play,self.setup)['phase']=='active')
            initial = dict(branch=None,cursor=0,previous=None)
            head = self._head(initial)
            row = self.db.db.execute('INSERT INTO intro_reviews VALUES(?,?,?) '
                                     'ON CONFLICT(play) DO NOTHING',(self.play,head,wire(initial)))
            require(row.rowcount==1)
            return head
        return self.db._transaction(insert)

    def _frame(self, state):
        branch = state['branch'] if state['branch'] is not None else 0
        return self.paths[branch][state['cursor']]

    def recover(self, expected):
        head,state = self._read()
        require(fingerprint(expected) and compare_digest(head,expected))
        return json.loads(self._frame(state))

    def acknowledge(self, expected, observed):
        """Record the next verified app observation, never infer a missing one."""
        fields(observed, 'kind','actor','stamp')
        require(fingerprint(expected) and fingerprint(observed['stamp']))
        body = wire(observed)
        def commit():
            head, old = self._read()
            if old['previous']==expected:
                require(body==self._frame(old))
                return head
            require(compare_digest(head,expected))
            step = old['cursor']+1
            matches = [i for i,rows in enumerate(self.paths)
                       if old['branch'] in (None,i) and step<len(rows) and rows[step]==body]
            require(len(matches)==1)
            new = dict(branch=matches[0], cursor=step, previous=head)
            next_head = self._head(new)
            row = self.db.db.execute('UPDATE intro_reviews SET head=?,body=? '
                                     'WHERE play=? AND head=?',(next_head,wire(new),self.play,head))
            require(row.rowcount==1)
            return next_head
        return self.db._transaction(commit)
