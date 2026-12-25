"""Join an active setup receipt to a host-owned, replayed reader session.

All arguments except the action ID come from the trusted local host. The
caller keeps the latest binding separately from any player-facing export.
The reader can return approved reveal events. It never receives draw data.
"""
import hmac
from starts import require, fields, token


class StartReader:
    def __init__(self, database, policy, revision, reader, *, campaign, writer, basis):
        self.db, self.policy, self.revision = database, policy, revision
        self.reader, self.campaign, self.writer, self.basis = reader, campaign, writer, basis
        require(all(token(x) for x in (campaign, writer, revision)))
        require(isinstance(basis, str) and len(basis) == 64)

    def _check(self, play, head):
        data = self.db.recover(play, head, self.policy, self.revision)
        origin = self.db._load(play, head)['origin']
        require(origin['campaign'] == self.campaign and origin['writer'] == self.writer)
        return data['sequence']

    def _open(self, grant):
        fields(grant, 'play', 'setup', 'reader', 'tag')
        play, head, reader = grant['play'], grant['setup'], grant['reader']
        require(isinstance(grant['tag'], str) and hmac.compare_digest(
            self.db._seal(['reader-1', self.basis, play, head, reader]), grant['tag']))
        return play, head, reader

    def _checkpoint(self, play, setup, reader):
        return dict(play=play, setup=setup, reader=reader,
                    tag=self.db._seal(['reader-1', self.basis, play, setup, reader]))

    def project(self, play, head, *, previous=None, action=None):
        """Return the new private checkpoint beside the current actor's view.

        Supply the same acknowledged reader input to reconcile a lost update.
        A setup change or a different command may never authorize a redraw.
        """
        checkpoint = None
        if previous is not None:
            old_play, old_head, checkpoint = self._open(previous)
            require(old_play == play)
        else:
            require(action is None)
            old_head = head
        sequence = self._check(play, head)
        result = self.reader(play, checkpoint, action)
        fields(result, 'view', 'checkpoint', 'events', 'basis')
        view, events = result['view'], result['events']
        require(view['play'] == play and result['basis'] == self.basis and token(view['actor']))
        require(type(events) is list and sequence <= len(events) <= sequence+1)
        saved = self.db._load(play, head)['events']
        require(saved == events[:sequence])
        if old_head != head:
            # Reconciliation after a grant must recover exactly the action
            # whose receipt was lost. Never accept a different branch.
            require(action is not None and sequence == len(events) and sequence > 0)
            before = self.db._load(play, head)
            before['events'] = saved[:-1]
            require(self.db._seal(before) == old_head)
        if len(events) > sequence:
            require(previous is not None and action is not None and old_head == head)
            event = events[-1]
            require(event['writer'] == self.writer)
            head = self.db.disclose(play, head, event, approved=self.db.approval(play, head, event))
        public = dict(view, discoveries=self.db.view(play, head, view['actor'])['known'])
        return self._checkpoint(play, head, result['checkpoint']), public

    def migrate(self, previous, target, approved_pairs):
        play, head, reader = self._open(previous)
        self._check(play, head)
        # A setup procedure revision may change without changing the reader.
        # A changed reader basis needs an explicit migration of its own.
        self.project(play, head, previous=previous)
        migrated = self.db.migrate(play, head, self.policy, target, approved_pairs)
        return self._checkpoint(play, migrated, reader)
