"""Inspect a reviewed base through an exact candidate OID, entirely offline.

Run this installed tool from a trusted checkout, including when --repo points to
another checkout. Read Git objects, never the candidate's programs or index.
"""
import argparse
from collections import defaultdict
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

if __package__:
    from . import check, destination
else:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import check, destination


LIMIT = 50 * 1024**2
SCANNER = 'tools/repository/check.py'


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def _git(repo, *args, stdin=b'', allow=(0,), stream=False):
    env = {k:v for k,v in os.environ.items() if not k.startswith('GIT_')}
    env.update(GIT_CONFIG_NOSYSTEM='1', GIT_CONFIG_GLOBAL=os.devnull, GIT_ALLOW_PROTOCOL='none',
               GIT_NO_LAZY_FETCH='1', GIT_NO_REPLACE_OBJECTS='1', GIT_TERMINAL_PROMPT='0')
    cmd = ['git', '-c', 'core.fsmonitor=false', '-c', 'core.commitGraph=false',
           '-c', 'core.ignoreCase=false', *args]
    options = dict(cwd=repo, env=env, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    if stream:
        return subprocess.Popen(cmd, stdin=subprocess.PIPE, **options)
    result = subprocess.run(cmd, input=stdin, timeout=120, **options)
    require(result.returncode in allow, 'Git range unavailable or incomplete')
    return result.stdout


def _read(batch, oid, kind):
    batch.stdin.write(oid.encode('ascii') + b'\n')
    batch.stdin.flush()
    header = batch.stdout.readline().split()
    require(len(header)==3 and header[:2]==[oid.encode(),kind] and header[2].isdigit(),
            'missing or unexpected object')
    size = int(header[2])
    require(size < LIMIT, 'object size requires review')
    data = batch.stdout.read(size)
    require(len(data)==size and batch.stdout.read(1)==b'\n', 'incomplete Git object')
    return data


def _safe(data, name=None):
    require(b'\0' not in data and b'\r\n' not in data, 'unexpected binary or CRLF')
    data.decode('utf-8')
    for match in check.SENSITIVE.finditer(data):
        require(sha256(match.group()).hexdigest()[:20] in check.FIXTURES.get(name, ()),
                'sensitive content or local identity')


def _tree(repo, commit):
    """Validate the full namespace, including old names on moves and removals."""
    raw = _git(repo, 'ls-tree', '--full-tree', '-r', '-t', '-l', '-z', commit)
    seen, files, directories, parents = {}, {}, set(), set()
    for entry in raw.split(b'\0')[:-1]:
        meta, _, path = entry.partition(b'\t')
        parts = meta.split()
        require(path and len(parts)==4, 'ambiguous tree entry')
        mode, kind, oid, size = parts
        name = path.decode('utf-8')
        require(name not in files and name not in directories, 'duplicate path')
        if '/' in name:
            parents.add(name.rpartition('/')[0])
        if kind==b'tree' and mode==b'040000':
            directories.add(name)
            continue
        require(kind==b'blob' and mode in (b'100644',b'100755'), 'link or unsupported mode')
        require(name!='gradlew' or mode==b'100755', 'wrapper mode changed')
        require(size.isdigit() and int(size)<LIMIT, 'unknown or oversized file')
        require(not any(check.check_path(name,seen)), 'private, unreviewed or incompatible path')
        _safe(path)
        files[name] = oid.decode('ascii')
    require(directories==parents and '.gitignore' in files, 'incomplete tree or ignore policy')
    return files


def _ignore(policies, contents):
    # One batch per distinct rule set. A later negation must never authorize a
    # path excluded by the approved base, even if the file has since vanished.
    with tempfile.TemporaryDirectory() as tmp:
        _git(tmp, 'init', '-q', '--template=')
        for oid, paths in policies.items():
            (Path(tmp)/'.gitignore').write_bytes(contents[oid])
            ignored = _git(tmp, 'check-ignore', '--no-index', '--stdin', '-z',
                           stdin=b''.join(p.encode()+b'\0' for p in sorted(paths)), allow=(0,1))
            require(not ignored, 'ignored path in history')


def _audit(repo, base, tip, tag):
    fmt = _git(repo, 'rev-parse', '--show-object-format').strip()
    width = {b'sha1':40, b'sha256':64}.get(fmt)
    for oid in [base,tip] + ([] if tag is None else [tag]):
        require(isinstance(oid,str) and len(oid)==width and re.fullmatch('[a-f0-9]+',oid),
                'full object IDs required')
    require(base!=tip or tag is not None, 'no outgoing commits')
    require(_git(repo,'rev-parse','--is-shallow-repository').strip()==b'false', 'shallow history')
    grafts = _git(repo,'rev-parse','--git-path','info/grafts').decode().rstrip('\n')
    require(not (repo/grafts).exists() and not _git(repo,'for-each-ref','refs/replace'),
            'substituted history')
    _git(repo,'merge-base','--is-ancestor',base,tip)
    commits = _git(repo,'rev-list','--reverse','--topo-order',base+'..'+tip,'--').decode().splitlines()
    require(base==tip or (commits and commits[-1]==tip), 'uncertain ancestry')

    original = _tree(repo,base)
    pending = defaultdict(set)
    policies = defaultdict(set)
    trusted = original['.gitignore']
    policies[trusted].update(original)
    policy = Path(check.__file__).read_bytes()
    files = original
    tree = tag_ref = None
    with _git(repo,'cat-file','--batch',stream=True) as batch:
        if SCANNER in original:
            require(_read(batch,original[SCANNER],b'blob')==policy, 'trusted scanner revision mismatch')
        for commit in [base, *commits]:
            record = _read(batch,commit,b'commit')
            first = record.partition(b'\n')[0]
            require(first.startswith(b'tree '), 'missing commit tree')
            tree = first[5:].decode('ascii')
            if commit==base:
                continue
            _safe(record)
            files = _tree(repo,commit)
            policies[trusted].update(files)
            policies[files['.gitignore']].update(files)
            # Prior accepted bytes are reusable only at their original paths.
            for name, oid in files.items():
                if original.get(name)!=oid:
                    require(name not in check.BINARY or name==check.WRAPPER,
                            'new binary requires independent review')
                    pending[oid].add(name)
        if tag is not None:
            record = _read(batch,tag,b'tag')
            _safe(record)
            headers, _, message = record.partition(b'\n\n')
            lines = headers.splitlines()
            require(len(lines)==4 and lines[:2]==[b'object '+tip.encode(),b'type commit']
                    and lines[2].startswith(b'tag ') and lines[3].startswith(b'tagger ')
                    and message.strip(), 'annotated tag must name the exact target')
            tag_ref = 'refs/tags/' + lines[2][4:].decode()
            destination.check_ref(tag_ref,'tag')
        contents = {}
        for oid in pending.keys() | policies.keys():
            data = _read(batch,oid,b'blob')
            if oid in policies:
                contents[oid] = data
            for name in pending[oid]:
                if name==check.WRAPPER:
                    require(sha256(data).hexdigest()==check.JAR_SHA, 'wrapper mismatch')
                    continue
                if check.REVIEW_PIN.fullmatch(name):
                    require(re.fullmatch(rb'[0-9a-f]{64}\n?', data), 'review digest mismatch')
                _safe(data,name)
        batch.stdin.close()
        require(batch.wait(timeout=30)==0, 'incomplete batch')
    _ignore(policies, contents)
    return dict(base=base, tip=tip, tag=tag, tagRef=tag_ref, tree=tree, commits=len(commits),
                blobs=len(pending), files=len(files), policy=sha256(policy).hexdigest(),
                ignore=sha256(contents[trusted]).hexdigest())


def audit(repo, base, tip, *, tag=None):
    """Return redacted evidence or raise ValueError. No checkout, prompts or network."""
    try:
        return _audit(Path(repo).resolve(strict=True), base, tip, tag)
    except (OSError, UnicodeError, subprocess.SubprocessError):
        raise ValueError('unreadable range requires review') from None


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', help='reviewed base commit OID')
    parser.add_argument('tip', help='proposed tip commit OID')
    parser.add_argument('--repo',default='.')
    parser.add_argument('--tag',help='annotated Android tag object OID')
    args = parser.parse_args()
    try:
        print(json.dumps(audit(args.repo,args.base,args.tip,tag=args.tag),sort_keys=True))
    except ValueError as error:
        parser.exit(1, 'Transfer held for review. '+str(error)+'\n')
