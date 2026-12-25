"""Adapt an existing prepared chat play to the memory engine on local storage."""
from contextlib import closing, contextmanager
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
import fcntl
import hashlib
import json
import os

from .session import Story, commit, require
from .store import Journal


def _pairs(items):
    result = {}
    for key, value in items:
        require(key not in result, 'Duplicate JSON key')
        result[key] = value
    return result


def decode(text):
    return json.loads(text, object_pairs_hook=_pairs)


def read(path):
    return decode(path.read_text(encoding='utf8'))


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def current():
    folder = Path(__file__).resolve().parents[2] / 'private' / 'campaigns'
    candidates = [p.parent for p in folder.glob('*/active.json')]
    require(len(candidates)==1,'Specify the campaign folder with --root')
    return candidates[0]


def _under(root, name):
    path = (root / name).resolve()
    require(path.is_relative_to(root), 'Outside the campaign folder')
    return path


def _sync(folder):
    fd = os.open(folder, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


class Local:
    """Only the setup hashes are read from the sealed layer. No secrets in the binding."""

    def __init__(self, root=None):
        self.root = root = Path(root or current()).resolve()
        a = read(root / 'active.json')
        cp = read(root / 'checkpoint.json')
        self.folder = _under(root, cp['chatTest']['folder'])
        initial = _under(root, a['initial'])
        reading = _under(root, a['reading'])
        require(a['gmOnly'] is True and a['play']==self.folder.parent.name and
                self.folder.parent==initial.parent==reading.parent and
                self.folder.parent.parent==root/'plays', 'Play path mismatch')
        require(digest(initial)==a['initialSha256'] and digest(reading)==a['sha256'], 'Setup mismatch')
        require(not self.folder.stat().st_mode & 0o077, 'Play folder is not private')
        s = read(initial)
        require(s['bindingDigest']==a['sha256'] and cp['campaign']==a['campaign'] and
                cp['revision']==s['sourceRevision']==a['parentRevision'] and
                s['seq']==1 and all(s[k]==a[k] for k in ('campaign','revision','play')), 'Wrong setup')
        self.binding = {k:s[k] for k in ('campaign','revision','play','bindingDigest','sourceRevision')}
        legacy = self.folder/'turn-000002.json'
        require(list(self.folder.glob('turn-*.json'))==[legacy], 'Check for extra old-format turns')
        self.legacy = read(legacy)
        require(all(self.legacy[k]==v for k,v in self.binding.items()) and self.legacy['seq']==2
                and self.legacy['event']=='scene.open', 'Legacy opening mismatch')
        self.binding.update(startSeq=s['seq'],startTick=s['tick'],initialHash=a['initialSha256'],
                            openingHash=digest(legacy),version=1)
        self.db = self.folder/'memory.sqlite'
        self.mirror = self.folder/'recovery.sqlite'
        self.player = self.folder/'player.md'

    @contextmanager
    def locked(self):
        # Serialise the journal and projections together across CLI processes.
        fd = os.open(self.folder, os.O_RDONLY | os.O_DIRECTORY)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX)
            yield
        finally:
            os.close(fd)

    def load(self, path):
        with closing(Journal(path,self.binding)) as journal:
            return Story(journal.events())

    def imported(self, exchange):
        require(set(exchange)=={'inputs','narration','source','memories'}, 'Missing transcript evidence')
        row = self.legacy
        initial = deepcopy(row['changes'])
        # The first player handout carried a few public traits omitted from the old event.
        extras = exchange['source'].get('sheetFields',{})
        require(not extras.keys() - {'traits','languages','expertise','soloSafeguardRule'} and
                not extras.keys() & initial['pc'].keys(),'Invalid handout fields')
        initial['pc'].update(extras)
        return dict(kind='opening',actor=row['actor'],request=row['request'],tick=row['tick'],
                    changes=initial,draws=row['draws'],**exchange)

    def initialize(self, exchange):
        with self.locked():
            require(not self.mirror.exists() or self.db.exists(), 'Restore the existing copy first')
            data = self.imported(exchange)
            # Validate before creating a file and never replace a different opening.
            from .session import entry
            Story([dict(entry(**data),seq=2)])
            with closing(Journal(self.db,self.binding,create=True)) as journal:
                saved = commit(journal,data,1,importing=True)
                self.publish(journal)
            return saved

    def check_copy(self, story):
        if not self.mirror.exists():
            return False
        mirror = self.load(self.mirror)
        require(mirror.events==story.events[:len(mirror.events)], 'Conflicting backup. Inspect both histories')
        return mirror.head==story.head

    def publish(self, journal):
        """Call under the folder lock. Repeating after interruption is safe."""
        from .render import journal_text
        story = Story(journal.events())
        copied = self.check_copy(story)
        public = journal_text(story).encode('utf-8')
        with TemporaryDirectory(dir=self.folder) as tmp:
            if not copied:
                copy = Path(tmp)/'snapshot'
                journal.backup(copy)
                require(self.load(copy).events==story.events, 'Backup verification failed')
                os.replace(copy,self.mirror)
            if not self.player.is_file() or self.player.read_bytes()!=public:
                file = Path(tmp)/'journal'
                with file.open('xb') as out:
                    os.fchmod(out.fileno(),0o600)
                    out.write(public)
                    out.flush()
                    os.fsync(out.fileno())
                os.replace(file,self.player)
            _sync(self.folder)
        return story

    def operate(self, command=None, *, rebuild_views=False, snapshot=None):
        with self.locked(), closing(Journal(self.db,self.binding)) as journal:
            story = Story(journal.events())
            same = self.check_copy(story)
            receipt = None
            if command is not None:
                receipt = command(journal)
                story = self.publish(journal)
            elif rebuild_views or not same:
                story = self.publish(journal)
            if snapshot:
                self.archive(journal, snapshot)
            return story, receipt

    def archive(self, journal, name):
        require(name and name.isascii() and name.replace('-','').isalnum(), 'Use a simple snapshot name')
        path = self.folder/'snapshots'/(name+'.sqlite')
        require(not path.parent.is_symlink(), 'Invalid snapshot directory')
        journal.backup(path)
        _sync(path.parent)
