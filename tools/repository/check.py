"""Audit all Git index entries and their actual blobs. No network or file writes."""
import hashlib
import json
from pathlib import PurePosixPath
import re
import subprocess
import sys
import unicodedata

WRAPPER = 'gradle/wrapper/gradle-wrapper.jar'
JAR_SHA = 'ad16bca46cb71bb5887c546860d93992aeee35c1fdaf4a242b0a612375d937e0'
BINARY = {WRAPPER, 'game/scene.bin', 'game/Cinzel.ttf', 'android/res/drawable-xxxhdpi/hero.png',
          'android/res/mipmap-xxxhdpi/ic_launcher.png', 'design/camera-icons/free.png',
          'design/camera-icons/follow.png', 'design/camera-icons/sticky-follow.png'}
TEXT = set('md cjs js mjs py css json xml java sh svg txt html andnd sha256 notes csv tsv service gradle kts properties kt'.split())
ROOT = {'.gitattributes', '.gitignore', 'gradlew', 'gradlew.bat', 'release'}
REVIEW_PIN = re.compile(r'tools/universal_effects/(?:altitude|logic|operations|records|reviews/[a-z][a-z0-9-]*)\.pin')
RESERVED = re.compile(r'(?:con|aux|prn|nul|conin\$|conout\$|(?:com|lpt)[0-9¹²³])$', re.I)
SENSITIVE = re.compile(rb'''(?ix)
    -----BEGIN\s+(?:[A-Z0-9]+\s+)*PRIVATE\s+KEY-----
    |\b(?:gh[pousr]_|github_pat_|sk-(?:proj-|svcacct-)?|AIza|xox[baprs]-)[A-Za-z0-9_-]{20,}
    |\b(?:AKIA|ASIA)[A-Z0-9]{16}\b
    |https?://[^/\s'"]+:[^/\s'"]+@
    |\bBearer\s+[A-Za-z0-9_+/.-]{24,}
    |\b(?:password|storePassword|keyPassword|api[_-]?key|client_secret|auth_token|access_token|refresh_token|secret|token|device[_-]?id|android[_-]?id)
       ["']?\s*[:=]\s*["'][\w+./=-]{12,}["']
    |(?:/home/[a-z0-9._-]+/|[a-z]:[\\/]+Users[\\/]+[a-z0-9._-]+[\\/]|/Users/[a-z0-9._-]+/|codex://threads/[a-f\d-]{30,})
''')
# Only the exact synthetic values exercised in offline negative tests are exempt.
FIXTURES = {
    'tests/area-isolation.cjs': ['e83507634f2ab1a17ee2'],
    'tests/chatgpt-auth47.cjs': ['e4ddc357ec44bf6a5fcc', '245bf3a47bfac53414c3'],
    'tests/production-award-session43.cjs': ['879fecdd0ba340319ff1'],
    'tests/production-desktop43.cjs': ['c3d44a29cd3589e14a33'],
    'tests/spell-build/overnight-high-more.cjs': ['d0d1eed8c870b5ee3be3'],
    'tests/spell-build/overnight-high-spells.cjs': ['d0d1eed8c870b5ee3be3'],
    'tests/spell-build/overnight-remaining-field.cjs': ['d0d1eed8c870b5ee3be3'],
    'tests/spell-build/overnight-remaining-reactions.cjs': ['2f9a6ca1bf268cc85c7d'],
    'tests/spell-build/overnight-remaining-room.cjs': ['7d4345dccba8f9a5dafc', 'd150984bdc4132e8fabc'],
    'tests/spell-build/overnight-selector.cjs': ['5e71e7963bcbe4faad2f', '1ae5e3c975f6ba01f29a', 'ab90d255b0af496144a4'],
    'tests/spell-levels/2/find-traps.cjs': ['5d9ad046a51eb4524a17'],
    'tests/spell-levels/4/dominate-beast.cjs': ['d150984bdc4132e8fabc'],
    'tests/spell-reader-strike.cjs': ['ca64ac7ec7d6b3f08d7c'],
}

def git(*args):
    return subprocess.check_output(['git', *args])

def check_path(name, seen):
    if len(name.encode('utf-16-le')) // 2 > 200:
        yield 'exceeds 200 UTF-16 units (reserve 59 for checkout root)'
    parts = name.split('/')
    for i, part in enumerate(parts):
        if (not part or part.endswith((' ', '.')) or re.search(r'[<>:"\\|?*\x00-\x1f]', part)
                or RESERVED.fullmatch(part.split('.')[0].rstrip())):
            yield 'invalid Windows path'
        prefix = '/'.join(parts[:i+1])
        folded = unicodedata.normalize('NFC', prefix).casefold()
        identity = prefix, i == len(parts)-1
        if seen.setdefault(folded, identity) != identity:
            yield 'Windows path collision with ' + seen[folded][0]
        if part.casefold() in {'.git', 'private', '.aws', '.codex-attachments', 'saves', 'node_modules',
                               'local.properties', 'credentials.json', 'secrets.json', 'key.properties'}:
            yield 'local data'
    if name not in ROOT | BINARY and PurePosixPath(name).suffix[1:] not in TEXT and not REVIEW_PIN.fullmatch(name):
        yield 'unreviewed file type'

def audit():
    errors, seen, totals = [], {}, {}
    entries = {}
    for record in git('ls-files', '-s', '-z').split(b'\0')[:-1]:
        metadata, raw = record.split(b'\t', 1)
        mode, oid, stage = metadata.decode().split()
        name = raw.decode()
        errors.extend([name, reason] for reason in check_path(name, seen))
        if stage != '0' or mode not in {'100644', '100755'}:
            errors.append([name, 'conflict, link or nested repository'])
        elif name == 'gradlew' and mode != '100755':
            errors.append([name, 'wrapper must be executable'])
        else:
            entries[name] = oid
    if not entries:
        raise SystemExit('empty index')
    ignored = subprocess.run(['git', '-c', 'core.excludesFile=', 'check-ignore', '--no-index', '--stdin', '-z'],
                             input=b''.join(n.encode()+b'\0' for n in entries), stdout=subprocess.PIPE)
    if ignored.returncode not in (0, 1):
        raise SystemExit('ignore check failed')
    errors.extend([n.decode(), 'ignored but staged'] for n in ignored.stdout.split(b'\0') if n)
    with subprocess.Popen(['git', 'cat-file', '--batch'], stdin=subprocess.PIPE, stdout=subprocess.PIPE) as proc:
        for name, oid in entries.items():
            proc.stdin.write(oid.encode()+b'\n')
            proc.stdin.flush()
            sha, kind, size = proc.stdout.readline().split()
            size = int(size)
            if sha.decode() != oid or kind != b'blob':
                raise SystemExit('unreadable blob')
            row = totals.setdefault(name.split('/')[0], {'files': 0, 'bytes': 0})
            row['files'] += 1
            row['bytes'] += size
            if size >= 50 * 1024**2:
                errors.append([name, '50 MiB or larger'])
                while size:
                    chunk = proc.stdout.read(min(1024**2, size))
                    if not chunk:
                        raise SystemExit('truncated blob')
                    size -= len(chunk)
                data = b''
            else:
                data = proc.stdout.read(size)
            if proc.stdout.read(1) != b'\n':
                raise SystemExit('truncated stream')
            if name == WRAPPER and hashlib.sha256(data).hexdigest() != JAR_SHA:
                errors.append([name, 'wrapper hash mismatch'])
            if REVIEW_PIN.fullmatch(name) and not re.fullmatch(rb'[0-9a-f]{64}\n?', data):
                errors.append([name, 'expected one SHA-256 review digest'])
            if name not in BINARY:
                if b'\0' in data or b'\r\n' in data:
                    errors.append([name, 'unexpected binary or non-LF index'])
                for match in SENSITIVE.finditer(data):
                    if hashlib.sha256(match.group()).hexdigest()[:20] not in FIXTURES.get(name, ()):
                        errors.append([name, 'review credentials or local identity', data.count(b'\n', 0, match.start())+1])
            elif b'/home/' in data:
                errors.append([name, 'embedded home path'])
        proc.stdin.close()
        if proc.wait():
            raise SystemExit('Git blob reader failed')
    fingerprint = hashlib.sha256(git('ls-files', '-s', '-z')).hexdigest()
    print(json.dumps({'files':len(entries), 'bytes':sum(v['bytes'] for v in totals.values()),
                      'index_sha256':fingerprint, 'roots':totals, 'errors':errors}, indent=2))
    return int(bool(errors))

if __name__ == '__main__':
    sys.exit(audit())
