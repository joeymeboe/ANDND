"""Only the two reviewed game assets can enter the publication path."""
import hashlib
import json
import sys
import zipfile
import runpy
from pathlib import Path
import os
import contextlib
from xml.etree import ElementTree

def release(entries):
    allowed = {'assets/ANDND-Play.html','assets/house-worker.js'}
    names = [name for name in entries if name.startswith('assets/')]
    if len(names) != 2 or set(names) != allowed:
        raise ValueError('Unapproved Android assets or diagnostic fixture')

def main(mode, path):
    with zipfile.ZipFile(path) as apk:
        if mode == '--release':
            release(apk.namelist())
            return
        if mode != '--fixture' or apk.testzip() or apk.read('assets/ANDND-DIAGNOSTIC') != b'Unsigned offline test only':
            raise ValueError('Invalid fixture')
        try:
            release(apk.namelist())
        except ValueError:
            pass
        else:
            raise ValueError('Fixture admitted')
        release([name for name in apk.namelist() if name != 'assets/ANDND-DIAGNOSTIC'])
        pins = {n: hashlib.sha256(apk.read(n)).hexdigest() for n in apk.namelist() if n.startswith('assets/') or n == 'classes.dex'}
        audit = runpy.run_path('tests/release-audit.py')
        sdk = Path(os.environ['ANDROID_HOME']) / 'build-tools/35.0.0'
        actual = audit['package'](audit['command'](sdk/'aapt2', 'dump', 'badging', path),
            audit['command'](sdk/'aapt2', 'dump', 'xmltree', '--file', 'AndroidManifest.xml', path))
        manifest = ElementTree.parse('android/AndroidManifest.xml').getroot()
        ns = '{http://schemas.android.com/apk/res/android}'
        if actual != (int(manifest.get(ns+'versionCode')), manifest.get(ns+'versionName')):
            raise ValueError('Wrong fixture identity')
        allowed = audit['RES'] | {'assets/ANDND-Play.html','assets/house-worker.js',
            'assets/ANDND-DIAGNOSTIC','AndroidManifest.xml','classes.dex'}
        if len(apk.namelist()) != len(allowed) or set(apk.namelist()) != allowed:
            raise ValueError('Unexpected diagnostic package member')
        files = {n:apk.read(n) for n in allowed}
        inputs = (files, pins[audit['HTML']], pins[audit['DEX']], actual[1])
        audit['check_game'](*inputs)
        with contextlib.redirect_stdout(sys.stderr):
            audit['self_test'](*inputs, sdk, Path(path))
        print(json.dumps(dict(assets=pins, auditNegatives=True, fixtureRefused=True, signed=False, published=False)))

if __name__ == '__main__':
    main(*sys.argv[1:])
