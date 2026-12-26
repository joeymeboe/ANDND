#!/usr/bin/env python3
"""Pack or recheck a private base/ and staged/ pair from the project root.

Use only explicitly authorized public text files. Nothing is applied to the
project. Status 0 = reconstructed, 1 = blocked, 3 = separate review required.
No status grants approval.
"""
import argparse
import difflib
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from handoffs.files import _directory, _path, _read
from repository.check import BINARY, check_path, SENSITIVE, FIXTURES


def digest(data):
    return hashlib.sha256(data).hexdigest() if data is not None else None


def validate(names):
    seen = {}
    for name in names:
        if (not isinstance(name, str) or _path(name) != name
                or not re.fullmatch(r'[A-Za-z0-9_][A-Za-z0-9_.-]*(?:/[A-Za-z0-9_][A-Za-z0-9_.-]*)*', name)
                or not (name.startswith(('game/', 'campaign/', 'android/', 'tools/', 'tests/', 'design/'))
                        or name in {'AGENTS.md', 'ROADMAP.md', 'TODO.md', 'release'})
                or name in BINARY or list(check_path(name, seen))):
            raise ValueError('Expected a safe public source path')
    if len(set(names)) != len(names):
        raise ValueError('Duplicate or overlapping source paths')


def unit(root, name):
    if (not name.startswith('private/') or _path(name[8:]) != name[8:]
            or not re.fullmatch(r'private(?:/[A-Za-z0-9_-][A-Za-z0-9._-]*)+', name)):
        raise ValueError('Expected a private handoff directory')
    return _directory(root, name)


def read(folder, name):
    with _directory(folder, Path(name).parent, optional=True) as fd:
        item = None if fd is None else _read(fd, Path(name).name)
    return None if item is None else item[1]


def lines(name, data):
    if data is None:
        return []
    data.decode('utf-8')
    if b'\0' in data or b'\r' in data:
        raise ValueError('Only LF text supported')
    if any(digest(m.group())[:20] not in FIXTURES.get(name, ()) for m in SENSITIVE.finditer(data)):
        raise ValueError('Possible sensitive content, review source locally')
    return data.splitlines(keepends=True)


def warning(name, src, dst):
    if name == 'campaign/session-desktop40.cjs':
        return 'session bridge'
    if re.search(r'(^|/)reader[^/]*\.(json|sha256)$', name):
        return 'reader pins'
    if (name in {'AGENTS.md', 'release', 'game/build.cjs', 'android/AndroidManifest.xml'}
            or name.startswith(('tools/release/', 'campaign/offline/release/'))
            or re.search(r'(^|[./_-])polic(y|ies)([./_-]|$)', name, re.I)):
        return 'policy or release controls'
    def dependencies(data):
        return set(re.findall(rb'''\brequire\s*\(\s*["']([^"']+)["']\s*\)''', data))
    if (name.startswith('campaign/offline/runtime/')
            or name.startswith(('game/', 'campaign/')) and (src is None or dependencies(src) != dependencies(dst))):
        return 'possible desktop membership change'


def reconstruct(before, pins, patch):
    """Only our regenerated diff ever reaches patch, in an isolated directory."""
    with tempfile.TemporaryDirectory() as tmp:
        for name, data in before.items():
            dest = Path(tmp, name)
            dest.parent.mkdir(parents=True, exist_ok=True)
            if data is not None:
                dest.write_bytes(data)
        result = subprocess.run(['patch', '--batch', '--forward', '--fuzz=0', '-p1'],
                                cwd=tmp, input=patch, capture_output=True,
                                env={'LC_ALL': 'C', 'PATH': os.defpath})
        if result.returncode or result.stderr or b'offset ' in result.stdout:
            raise ValueError('Temporary patch reconstruction failed')
        files = {p.relative_to(tmp).as_posix(): p for p in Path(tmp).rglob('*') if p.is_file()}
        if files.keys() != pins.keys() or any(digest(p.read_bytes()) != pins[n]['after']
                                              for n, p in files.items()):
            raise ValueError('Reconstructed paths or postimages differ')


def unique(pairs):
    if len(dict(pairs)) != len(pairs):
        raise ValueError('Duplicate manifest key')
    return dict(pairs)


def manifest(fd):
    raw, patch = read(fd, 'hashes.json'), read(fd, 'integration.patch')
    if not raw or not patch:
        raise ValueError('Missing handoff files')
    doc = json.loads(raw, object_pairs_hook=unique)
    if (not isinstance(doc, dict) or doc.get('patch') != digest(patch)
            or not isinstance(doc.get('files'), dict) or not doc['files']
            or not isinstance(doc.get('frozen', {}), dict)):
        raise ValueError('Patch digest or manifest mismatch')
    validate([*doc['files'], *doc.get('frozen', {})])
    paths = re.findall(rb'^--- (?:a/([^\n]+)|/dev/null)\n\+\+\+ b/([^\n]+)\n@@ ', patch, re.M)
    if (any(old and old != new for old, new in paths)
            or sorted(new for _, new in paths) != sorted(name.encode() for name in doc['files'])):
        raise ValueError('Patch path list differs from manifest')
    return doc


def pack(root, fd, args):
    names = args.file + args.new
    if not names:
        raise ValueError('Declare at least one change')
    validate(names + args.freeze)
    before, pins, frozen, warnings = {}, {}, {}, {}
    chunks = []
    for name in names + args.freeze:
        src, dst = read(fd, 'base/' + name), read(fd, 'staged/' + name)
        if dst is None or (src is None) != (name in args.new):
            raise ValueError('Missing file or wrong new-file declaration for ' + name)
        a, b = lines(name, src), lines(name, dst)
        if name in args.freeze:
            if src != dst:
                raise ValueError('Frozen file changed in stage: ' + name)
            frozen[name] = digest(src)
            continue
        if a == b:
            raise ValueError('No representable change for ' + name)
        if reason := warning(name, src, dst):
            warnings[name] = reason
        before[name] = src
        pins[name] = {'before': digest(src), 'after': digest(dst)}
        old = b'/dev/null' if src is None else ('a/' + name).encode()
        for line in difflib.diff_bytes(difflib.unified_diff, a, b, old, ('b/' + name).encode()):
            chunks.append(line if line.endswith(b'\n') else line + b'\n\\ No newline at end of file\n')
    patch = b''.join(chunks)
    doc = dict(patch=digest(patch), files=pins, frozen=frozen)
    if args.action == 'check':
        saved = manifest(fd)
        if any(saved.get(k) != v for k, v in doc.items()):
            raise ValueError('Stored patch or source pins differ from declared stage')
    reconstruct(before, pins, patch)
    overlaps = set()
    for other in args.against:
        with unit(root, other) as peer:
            prior = manifest(peer)
        overlaps.update(prior['files'].keys() & (pins.keys() | frozen.keys()))
        overlaps.update(prior.get('frozen', {}).keys() & pins.keys())
    drift, already = [], []
    for name, data in before.items():
        current = read(root, name)
        if current != data:
            (already if digest(current) == pins[name]['after'] else drift).append(name)
    drift.extend(n for n, sha in frozen.items() if digest(read(root, n)) != sha)
    state = 'blocked' if drift or already or overlaps else 'review-required' if warnings else 'reconstructed'
    if args.action == 'pack' and state != 'blocked':
        outputs = {'integration.patch': patch, 'hashes.json': (json.dumps(doc, indent=2) + '\n').encode()}
        if any(read(fd, name) is not None for name in outputs):
            raise ValueError('Existing bundle, use check or a fresh directory')
        for name, data in outputs.items():
            handle = os.open(name, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600, dir_fd=fd)
            with os.fdopen(handle, 'wb') as output:
                output.write(data)
    print(json.dumps(dict(state=state, files=len(pins), frozen=len(frozen), patch=doc['patch'],
                          drift=drift, already=already, overlaps=sorted(overlaps), review=warnings)))
    return 1 if state == 'blocked' else 3 if warnings else 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['pack', 'check'])
    parser.add_argument('unit', help='private/<task> containing base/ and staged/')
    for key, help_text in [('file', 'existing sources to change'), ('new', 'new source files'),
                           ('freeze', 'sources that must stay unchanged'),
                           ('against', 'other private handoff directories to check for overlap')]:
        parser.add_argument('--' + key, nargs='+', action='extend', default=[], help=help_text)
    args = parser.parse_args()
    root = os.open('.', os.O_DIRECTORY | os.O_RDONLY)
    try:
        with unit(root, args.unit) as fd:
            return pack(root, fd, args)
    except (OSError, UnicodeError, json.JSONDecodeError, RecursionError):
        print(json.dumps({'state': 'blocked', 'reason': 'Check files, links, encoding, manifest or patch tool'}))
        return 1
    except ValueError as exc:
        print(json.dumps({'state': 'blocked', 'reason': str(exc)}))
        return 1
    finally:
        os.close(root)


if __name__ == '__main__':
    sys.exit(main())
