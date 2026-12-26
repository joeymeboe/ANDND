"""Bound a development batch to public sources, including uncommitted edits."""
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import tempfile

from automation import slug
from automation_checks import meter

# Mirror the public roots in .gitignore. Never read the private work area to find changes.
ROOTS = ('game', 'campaign', 'tests', 'tools', 'android', 'app', 'studio', 'design',
         'art', 'examples', 'evidence/production', 'gradle', 'release', 'AGENTS.md',
         'TESTING.md', 'README.md', 'ROADMAP.md', 'TODO.md', 'PROJECT_LOG.md', 'WINDOWS.md',
         'build.gradle.kts', 'settings.gradle.kts', 'gradle.properties', 'gradlew', 'gradlew.bat',
         '.gitignore', '.gitattributes')
SKIP = {'private', 'node_modules', '__pycache__', 'saves', 'players', 'accounts', 'secrets', '.git'}


def digest(data):
    return sha256(data).hexdigest()


def encode(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()


def folder(parent, name):
    dest = parent / slug(name)
    if dest.is_symlink():
        raise ValueError('Refusing linked batch directory')
    dest.mkdir(mode=0o700, exist_ok=True)
    return dest


def store(path, data):
    """Atomic create. Never replace a previous baseline, receipt or concurrent result."""
    f = tempfile.NamedTemporaryFile(dir=path.parent, delete=False)
    tmp = Path(f.name)
    try:
        with f:
            f.write(encode(data) + b'\n')
        os.link(tmp, path)
    finally:
        tmp.unlink()


def load(path):
    if path.is_symlink() or not path.is_file():
        raise ValueError('Expected an ordinary automation record')
    return json.loads(path.read_bytes())


def git_files(root, *args):
    try:
        result = subprocess.run(['git', *args, '--', *ROOTS], cwd=root, capture_output=True,
                                timeout=20, env={k:v for k,v in os.environ.items() if not k.startswith('GIT_')})
    except subprocess.TimeoutExpired as exc:
        raise ValueError('Checkout inspection timed out') from exc
    if result.returncode:
        raise ValueError('Cannot determine changed sources. Start a batch in a full checkout.')
    return {os.fsdecode(b) for b in result.stdout.split(b'\0') if b}


def snapshot(root):
    names = git_files(root, 'ls-files', '-z', '--cached', '--others', '--exclude-standard')
    files = {}
    for name in sorted(names):
        rel = Path(name)
        if rel.is_absolute() or '..' in rel.parts or SKIP.intersection(rel.parts):
            continue
        path = root / rel
        if path.is_symlink() or any((root / p).is_symlink() for p in rel.parents):
            raise ValueError('Linked source requires review: ' + name)
        if path.is_file():
            files[name] = digest(path.read_bytes())
    return files


def original(path):
    before = load(path)
    if before['v'] != 1 or before['digest'] != digest(encode(before['sources'])):
        raise ValueError('Invalid baseline, preserve it and use a fresh batch')
    return before['sources']


def changes(root, state, files):
    baseline = state / 'baseline.json'
    if baseline.exists() or baseline.is_symlink():
        old = original(baseline)
        return {name for name in old.keys() | files.keys() if files.get(name) != old.get(name)}, 'batch'
    # Compatibility for work already started before batch tracking. Include staged and new files.
    dirty = git_files(root, 'diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--name-only', '-z', 'HEAD')
    return dirty | git_files(root, 'ls-files', '-z', '--others', '--exclude-standard'), 'Git HEAD'


def locations(root, tree):
    run = folder(folder(root, 'private'), tree)
    return run, folder(run, 'automation-checks')


def mark(run, mode, agent):
    # Absent/foreign counter sources cannot be filled by another contributor.
    try:
        result = meter.run(run, mode, agent)
        return result.get('status', 'started' if mode == 'start' else 'measured')
    except FileExistsError:
        return 'already recorded'
    except (ValueError, OSError, KeyError, TypeError):
        return 'unavailable'


def begin(root, tree, agent):
    run, state = locations(root, tree)
    path = state / 'baseline.json'
    if not path.exists():
        files = snapshot(root)
        try:
            store(path, dict(v=1, sources=files, digest=digest(encode(files))))
        except FileExistsError:
            pass  # Simultaneous starts use the first complete snapshot.
    before = original(path)
    role = folder(state,'roles') / (slug(agent)+'.json')
    try:
        store(role,{'agent':agent})
    except FileExistsError:
        return len(before), 'already registered'
    return len(before), mark(run, 'start', agent)
