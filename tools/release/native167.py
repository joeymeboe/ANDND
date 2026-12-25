"""Offline DEX replay for the 166 -> 167 diagnostics transition."""
import json
from pathlib import Path
import runpy

# Reuse the historical compiler verbatim, keeping its own evidence immutable.
compiler = runpy.run_path('tools/release/native165.py')
digest = compiler['digest']
compile_sources = compiler['compile_sources']
SOURCE = compiler['SOURCE']
PRIOR = Path('private/diagnostics73/native/prior')
SIGNED = Path('private/release166/review/signed.json')


def inputs():
    files = [Path('tools/release/native167.py'), Path('tools/release/native165.py'),
             compiler['SETUP'], Path('android/build.sh'), SIGNED,
             compiler['PLATFORM'], compiler['D8'], compiler['D8'].parent / 'lib/d8.jar',
             *(compiler['JAVA'] / name for name in ('bin/java', 'bin/javac', 'bin/jar', 'lib/modules')),
             *sorted(PRIOR.glob('*.java')), *sorted(SOURCE.glob('*.java'))]
    return {str(path): digest(path) for path in files}


def rebuild():
    before = inputs()
    names = sorted(p.name for p in PRIOR.glob('*.java'))
    if names != sorted(p.name for p in SOURCE.glob('*.java')):
        raise ValueError('Unexpected Java inventory')
    changed = [name for name in names if digest(PRIOR / name) != digest(SOURCE / name)]
    if changed != ['AndndPerf.java', 'MainActivity.java', 'UpdatePanel.java']:
        raise ValueError('Unexpected diagnostics scope')
    old, original = compile_sources(PRIOR)
    if old != json.loads(SIGNED.read_bytes())['dex']:
        raise ValueError('Prior DEX was not reproduced')
    new, target = compile_sources(SOURCE)
    if new == old or target != original or inputs() != before:
        raise ValueError('Native change or inputs differ')
    return dict(code=167, previous=old, dex=new, target=target, changed=changed, inputs=before)


if __name__ == '__main__':
    print(json.dumps(rebuild(), indent=2))
