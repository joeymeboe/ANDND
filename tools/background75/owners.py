"""Check the #75 integration delta in a temporary directory. No playable build or app execution."""
import argparse
import json
from hashlib import sha256
from pathlib import Path
import os
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
EVIDENCE = ROOT / 'evidence/production/background75/r2'
JAVA = Path('android/src/io/joey/briarwick')
HOSTS = 'MainActivity AreaDocuments PortraitPicker UpdatePanel UpdateStore ZeroLink'.split()
WEB = ['game/zero-link44.js', 'game/session-ui.js', 'game/house-offline.js', 'campaign/offline/worker.js']
PATHS = sorted(WEB + [str(JAVA / (name+'.java')) for name in HOSTS])
EXPEDITION = sorted(['game/zero-link44.js', 'game/party73-sync.js',
                     'campaign/party73-sync.cjs', 'campaign/session-zero44.cjs'])


def digest(data):
    return sha256(data).hexdigest()


def stage(temp, source, name, paths):
    delta = (EVIDENCE / (name+'.patch')).read_bytes()
    manifest = json.loads((EVIDENCE / (name+'.json')).read_bytes())
    if digest(delta) != manifest['patch'] or sorted(manifest['files']) != paths:
        raise ValueError('Review changed owner scope')
    for marker in ('--- a/', '+++ b/'):
        if [v[len(marker):] for v in delta.decode().splitlines() if v.startswith(marker)] != paths:
            raise ValueError('Unexpected patch paths')
    for path in paths:
        staged = temp / path
        raw = (staged if staged.exists() else ROOT / path).read_bytes()
        if source[path]['action'] != 'isolate' or (not staged.exists() and digest(raw) != source[path]['sha256']) or (
                digest(raw) != manifest['files'][path]['before']):
            raise ValueError(f'Review changed owner {path}')
        (temp / path).parent.mkdir(parents=True, exist_ok=True)
        (temp / path).write_bytes(raw)
    subprocess.run(['patch', '--batch', '--fuzz=0', '-s', '-p1'], cwd=temp, input=delta, check=True)
    for path in paths:
        if digest((temp / path).read_bytes()) != manifest['files'][path]['after']:
            raise ValueError(f'Unexpected staged result {path}')


def check(temp, upload):
    def run(*args):
        subprocess.run(args, cwd=temp, check=True)
    source = json.loads((ROOT / 'evidence/production/universal-effects/r1/1.4/owners.json').read_bytes())['source']
    stage(temp,source,'owners',PATHS)
    if upload:
        stage(temp,source,'3.4/upload',EXPEDITION)
        for path in EXPEDITION:
            run('node','--check',path)
        print('Expedition delta matched over the prior application patch. Four changed scripts parsed.')
        return
    for path in WEB:
        run('node', '--check', path)
    # Type check only. No endpoint, plugins, app class loader, keys or packaging.
    (temp / 'ZeroTarget.java').write_text(
        'package io.joey.briarwick; final class ZeroTarget {static final String ADDRESS="", PIN=""; static final int PORT=0;}')
    jdk = Path(os.environ['JAVA_HOME']) / 'bin'
    sdk = Path(os.environ['ANDROID_HOME']) / 'platforms/android-35/android.jar'
    java = []
    for path in sorted((ROOT/JAVA).glob('*.java')):
        rel = str(path.relative_to(ROOT))
        if rel not in PATHS and (source[rel]['action'] != 'isolate' or digest(path.read_bytes()) != source[rel]['sha256']):
            raise ValueError(f'Unexpected dependency {rel}')
        java.append(temp/rel if rel in PATHS else path)
    run(jdk/'javac', '-proc:none', '--release', '11', '-classpath', sdk,
        '-d', 'classes', 'ZeroTarget.java', *java)
    print(f'{len(PATHS)} pinned deltas, {len(WEB)} scripts parsed, {len(HOSTS)} Android owners type-checked')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--upload',action='store_true')
    with tempfile.TemporaryDirectory(prefix='bg75-owners-') as scratch:
        check(Path(scratch),parser.parse_args().upload)
