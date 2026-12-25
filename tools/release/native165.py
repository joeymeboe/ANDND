"""Offline independent DEX rebuild for the 164 -> 165 bridge change only."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

BASE = Path('private/release165/native')
SOURCE = Path('android/src/io/joey/briarwick')
DEV = Path.home() / 'Documents/Infinite Money/.android-dev'
JAVA = Path(os.environ.get('JAVA_HOME', DEV / 'jdk-21.0.13.1+2'))
SDK = Path(os.environ.get('ANDROID_HOME', DEV / 'sdk'))
PLATFORM = SDK / 'platforms/android-35/android.jar'
D8 = SDK / 'build-tools/35.0.0/d8'
SETUP = Path('campaign/zero-setup44.py')


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def inputs():
    return {str(p): digest(p) for p in [JAVA / 'bin/javac', JAVA / 'bin/jar', JAVA / 'bin/java',
            JAVA / 'lib/modules', PLATFORM, D8, D8.parent / 'lib/d8.jar', SETUP, Path('android/build.sh'),
            Path('tools/release/native165.py'), *sorted((BASE / 'prior').glob('*.java')),
            *sorted(SOURCE.glob('*.java'))]}


def compile_sources(src):
    with TemporaryDirectory(dir='/tmp') as name:
        work = Path(name)
        classes, dex, jar = work / 'classes', work / 'dex', work / 'host.jar'
        classes.mkdir()
        dex.mkdir()
        target = work / 'ZeroTarget.java'
        env = {**os.environ, 'JAVA_HOME': str(JAVA), 'PATH': f"{JAVA}/bin:{os.environ['PATH']}"}
        for command in [
            ['python3', '-I', '-B', SETUP, '--java', target],
            ['javac', '--release', '11', '-encoding', 'UTF-8', '-classpath', PLATFORM,
             '-d', classes, target, *sorted(src.glob('*.java'))],
            ['jar', 'cf', jar, '-C', classes, '.'],
            [D8, '--min-api', '26', '--lib', PLATFORM, '--output', dex, jar]
        ]:
            subprocess.run(command, env=env, check=True, stdout=subprocess.DEVNULL)
        if list(dex.iterdir()) != [dex / 'classes.dex']:
            raise ValueError('Unexpected DEX contents')
        return digest(dex / 'classes.dex'), digest(target)


def rebuild():
    before = inputs()
    prior = BASE / 'prior'
    changed = sorted(p.name for p in SOURCE.glob('*.java')
                     if not (prior / p.name).exists() or digest(p) != digest(prior / p.name))
    if changed != ['AndndPerf.java', 'MainActivity.java', 'ZeroLink.java'] or any(
            not (SOURCE / p.name).exists() for p in prior.glob('*.java')):
        raise ValueError('Unexpected Java scope')
    old, original = compile_sources(prior)
    if old != json.loads(Path('private/release164/review/signed.json').read_bytes())['dex']:
        raise ValueError('Prior DEX was not reproduced')
    new, target = compile_sources(SOURCE)
    if new == old or target != original or inputs() != before:
        raise ValueError('Native change or inputs differ')
    return dict(code=165, previous=old, dex=new, target=target, changed=changed, inputs=before)


if __name__ == '__main__':
    print(json.dumps(rebuild(), indent=2))
