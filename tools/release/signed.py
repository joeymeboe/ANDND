"""Inspect an already signed candidate without signing, selecting or approving it."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import runpy
import subprocess


def inspect(code):
    subprocess.run(['node', 'tools/release/review.cjs', str(code), 'verify-build'], check=True)
    subprocess.run(['node', 'tools/architecture_audit/guidance/gate.cjs', 'package'], check=True)
    audit = runpy.run_path('tests/release-audit.py')
    require, sha = audit['require'], audit['sha']
    base = Path(f'private/release{code}')
    plan = json.loads((base / 'plan.json').read_bytes())
    build = (base / 'review/build.json').read_bytes()
    reviewed = json.loads(build)
    tools = Path(os.environ['ANDROID_HOME']) / 'build-tools/35.0.0'
    audit['FILES'].add('assets/house-worker.js')
    seen = {}

    def load(n, expected=None):
        if n not in seen:
            file = Path(f'ANDND-0.{n}.apk')
            require(file.resolve() == file.absolute() and file.stat().st_nlink == 1, 'Aliased APK')
            digest = sha(file.read_bytes())
            require(audit['inspect'](file, tools) == (n, f'0.{n}'), 'Different APK identity')
            members = audit['payload'](file)
            require(sha(file.read_bytes()) == digest, 'Changed APK')
            seen[n] = digest, members
        digest, members = seen[n]
        require(expected is None or digest == expected, 'Unexpected APK digest')
        return digest, members

    _, old = load(plan['prior'], reviewed['predecessor'])
    _, installed = load(plan['installed'], plan['installedSha'])
    apk, current = load(code)
    dex = audit['DEX']
    require(installed[dex] == old[dex], 'Different installed native baseline')
    expected = sha(old[dex])
    if code in (165, 167):
        native = (base / 'native/receipt.json').read_bytes()
        require(sha(native) == reviewed['proofs'][str(base / 'native/receipt.json')],
                'Unreviewed native receipt')
        receipt = json.loads(native)
        require(receipt['code'] == code and receipt['previous'] == expected and receipt['dex'] == reviewed['nativeDex'],
                'Native transition differs from build approval')
        expected = reviewed['nativeDex']
    require(sha(current[dex]) == expected, 'Changed Android bytecode')
    for member in audit['RES']:
        require(installed[member] == old[member] == current[member], 'Changed native member ' + member)
    for member, key in [('assets/house-worker.js', 'worker'), (audit['HTML'], 'html')]:
        require(sha(current[member]) == reviewed[key], 'Changed asset ' + key)
    catalog = json.loads((base / 'desktop/candidate.json').read_bytes())
    return dict(scope=reviewed['scope'], author=reviewed['author'], approved=False, reason=None,
                reviewer=None, build=sha(build), html=reviewed['html'], worker=reviewed['worker'],
                desktop=catalog['artifacts']['desktop'], previous=reviewed['predecessor'],
                apk=apk, dex=sha(current[audit['DEX']]))


if __name__ == '__main__':
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('code', type=int)
    parser.add_argument('--inspect', metavar='REVIEWED_SHA')
    args = parser.parse_args()
    data = json.dumps(inspect(args.code), indent=2) + '\n'
    digest = hashlib.sha256(data.encode()).hexdigest()
    if args.inspect is not None:
        if digest != args.inspect:
            raise SystemExit('Changed signed inspection')
    else:
        out = Path(f'private/release{args.code}/review/signed.draft.json')
        if out.with_name('signed.json').exists():
            raise SystemExit('Existing signed decision')
        tmp = out.with_suffix(f'.{os.getpid()}')
        with tmp.open('x') as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(tmp, out)
        print(out, digest)
