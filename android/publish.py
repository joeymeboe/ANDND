"""Atomically publish a signed Android build to the enrolled ZeroTier client."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import tempfile
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
FEED = ROOT / 'private/zerotier44/updates'
NS = '{http://schemas.android.com/apk/res/android}'


def latest():
    marker = FEED / 'latest.json'
    return json.loads(marker.read_text()) if marker.is_file() else None


def status():
    meta = latest()
    if meta is None:
        print('No ZeroTier update published.')
        return
    sha = meta['sha256']
    label = 'PUBLISHED (awaiting phone)'
    for event, message in [('installed', 'INSTALLED'), ('staged', 'VERIFIED (ready to install)')]:
        receipt = FEED / (sha + '.' + event)
        if receipt.is_file() and json.loads(receipt.read_text()) == dict(code=meta['code'], sha256=sha):
            label = message
            break
    print(f"{label} ANDND-{meta['version']}.apk over ZeroTier. SHA-256 {sha}")


def atomic(path, data):
    with tempfile.NamedTemporaryFile(dir=FEED, delete=False) as out:
        tmp = Path(out.name)
        try:
            out.write(data)
            out.flush()
            os.fsync(out.fileno())
            os.replace(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)


def commit(meta, data, audit, reviewed):
    # Serialize the version check and both atomic replacements. The updater
    # continues serving the prior APK until the new marker is durable.
    if FEED.is_symlink() or FEED.stat().st_uid != os.getuid() or FEED.stat().st_mode & 0o077:
        raise SystemExit('A private update directory is required.')
    directory = os.open(FEED, os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        fcntl.flock(directory, fcntl.LOCK_EX)
        reviewed()
        old = latest()
        if old == meta:
            status()
            return
        if not old:
            raise SystemExit('Missing predecessor for enrolled phone.')
        current = (meta['code'], meta['version'])
        audit['version_check'](current, (old['code'], old['version']), current)
        atomic(FEED / (meta['sha256'] + '.apk'), data)
        os.fsync(directory)
        atomic(FEED / 'latest.json', (json.dumps(meta) + '\n').encode())
        os.fsync(directory)
        status()
    finally:
        os.close(directory)


def publish(apk, dry_run):
    import subprocess
    # Use the pinned signer and package checks from the Android release audit.
    man = ElementTree.parse(ROOT / 'android/AndroidManifest.xml').getroot()
    version = man.get(NS+'versionName')
    code = int(man.get(NS+'versionCode'))
    if (code < 45 or man.get('package') != 'io.joey.briarwick'
            or not re.fullmatch(r'\d+(?:\.\d+){1,3}',version)
            or apk.absolute() != ROOT / f'ANDND-{version}.apk' or apk.is_symlink()
            or not 0 < apk.stat().st_size <= 128*1024*1024):
        raise SystemExit('Invalid release identity, file or size.')
    subprocess.run(['python3','-I','-B',str(ROOT/'android/check-artifact.py'),'--release',str(apk)],check=True)
    data = apk.read_bytes()
    sha = hashlib.sha256(data).hexdigest()
    def reviewed():
        # Recheck the approved selection and predecessor under the publication lock too.
        script = """
        const q=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
        const {to}=require('./tools/architecture_audit/guidance/gate.cjs').requireGate('publish',q);
        if(to!==require('./campaign/mapmaking/v2/release/manage.cjs').liveName())throw Error('Unexpected desktop');
        process.stdout.write(to);
        """
        return subprocess.check_output(['node','-e',script],cwd=ROOT,
            input=json.dumps(dict(file=apk.name,sha=sha)),text=True)

    desktop = reviewed()
    audit = runpy.run_path(str(ROOT / 'tests/release-audit.py'))
    tools = Path(os.environ['ANDROID_HOME']) / 'build-tools/35.0.0'
    if (audit['inspect'](apk, tools) != (code, version)
            or hashlib.sha256(apk.read_bytes()).hexdigest() != sha):
        raise SystemExit('Package differs from the signed release.')
    # Direct publisher calls must bind the same selected desktop as release.sh.
    subprocess.run(['node', 'tests/movement-ownership.cjs', '--apk', str(apk.absolute()),
                    '--desktop', str(FEED.parent / desktop)], cwd=ROOT, check=True)
    if hashlib.sha256(apk.read_bytes()).hexdigest() != sha:
        raise SystemExit('Package changed during desktop comparison.')
    meta = dict(code=code,version=version,sha256=sha,bytes=len(data))
    old = latest()
    if not dry_run and old and old != meta and old['code'] >= code:
        raise SystemExit('A different build has already been published. Increment both Android versions.')
    if dry_run:
        print(f'DRY RUN {apk.name} SHA-256 {sha}. No publication or phone contact.')
        return
    commit(meta, data, audit, reviewed)


if __name__ == '__main__':
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    cmd = parser.add_mutually_exclusive_group(required=True)
    cmd.add_argument('--publish',type=Path)
    cmd.add_argument('--status',action='store_true')
    parser.add_argument('--dry-run',action='store_true')
    args = parser.parse_args()
    if args.status:
        status()
    else:
        publish(args.publish,args.dry_run)
