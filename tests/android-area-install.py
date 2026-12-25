"""Exercise the existing Android update flow on the area upgrade fixture.

Use an airplane-mode ANDND_TEST_* emulator ONLY. After android-area.cjs OLD,
run this with "prepare SERIAL OLD NEW WRONG" and then "install SERIAL OLD NEW".
WRONG is a higher, debug-only version signed by a second ephemeral test key.
Continue with android-area.cjs OLD NEW --fresh on that updated emulator.
For the next version run "carry SERIAL OLD NEW" using the same test profile.
"""
import os
from pathlib import Path
import re
from runpy import run_path
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
inbox = run_path(str(HERE / 'android-inbox.py'))
Trial, BOX, APP, require = (inbox[k] for k in ('Trial', 'BOX', 'APP', 'require'))


def prepare(trial, old, new, wrong):
    tools = Path(os.environ['ANDROID_HOME']) / 'build-tools' / '35.0.0'
    info = subprocess.check_output([tools / 'aapt2', 'dump', 'badging', wrong]).decode()
    cert = subprocess.check_output([tools / 'apksigner', 'verify', '--print-certs', wrong]).decode()
    invalid = re.search(r'(?m)^Signer #1 certificate SHA-256 digest: ([a-f0-9]+)$', cert)
    require(invalid and invalid[1] not in {
        os.environ['ANDND_TEST_CERT_SHA256'].lower(),
        'df8f40ce2bde171c490678770c8053673cf619f7abb9bbfd3b87e5e294f89c26'
    }, 'Use a distinct test signer')
    require(wrong.name == 'ANDND-0.19.apk' and "versionName='0.19'" in info
            and f"name='{APP}'" in info and 'application-debuggable' in info,
            'Expected a second test-only fixture')
    require(trial.list_files(BOX) == {'ANDND updates.txt'}, 'Expected a fresh test inbox')
    saves = trial.saves()
    trial.tap('Set up', context=('Set up local updates',))
    trial.grant()
    trial.find('Follow trail')
    unrelated = {
        'keep-trial.txt': b'Keep this unrelated trial document.\n',
        'ANDND-0.0.0.0.apk': old.read_bytes(),
        'ANDND-0.18.apk': new.read_bytes()[:1307],
        wrong.name: wrong.read_bytes(),
        'test-play.json': b'{"unrelated":true}'
    }
    for name, body in unrelated.items():
        trial.adb('shell', '-T', 'cat > ' + BOX + name, content=body)
    trial.push(old, BOX)
    for _ in range(44):
        if old.name not in trial.list_files(BOX):
            break
        time.sleep(.5)
    require(old.name not in trial.list_files(BOX), 'Expected removal of the installed duplicate')
    require(' ready' not in trial.find('Follow trail'), 'Staged wrong package')
    require('ready.apk' not in trial.shell('run-as', APP, 'ls', 'no_backup'), 'Unexpected staging')
    require(trial.saves() == saves, 'Save changed during scan')
    for name, body in unrelated.items():
        require(trial.adb('exec-out', 'cat', BOX + name) == body, 'Unrelated file changed')
    print('PASS local test inbox ignored wrong signer, partial, mislabeled and unrelated files')
    print('PASS removed installed duplicate only, both saved generations intact')


def adventure_saves(trial):
    key = inbox['digest'](b'andnd.area.v1')
    files = [trial.adb('exec-out', 'run-as', APP, 'cat',
                       f'no_backup/campaign-v1/{key}-{index}.json') for index in (0, 1)]
    require(all(data.startswith(b'{"version":1,') for data in files), 'Expected two verified generations')
    return [inbox['digest'](data) for data in files]


def carry(trial, old, new):
    """Use previously granted update access and cancel at the installer itself."""
    installer, digest = inbox['INSTALL'], inbox['digest']
    require((old.name, new.name) == ('ANDND-0.15.apk', 'ANDND-0.16.apk'), 'Wrong version pair')
    trial.assert_installed(old)
    trial.launch()
    # Compare the two native generations directly even while the app is replaced.
    others = ('ANDND-0.0.0.0.apk', 'ANDND-0.18.apk', 'ANDND-0.19.apk', 'keep-trial.txt', 'test-play.json')
    require(set(others) <= trial.list_files(BOX), 'Expected retained test inbox')

    def protected():
        return trial.saves() + adventure_saves(trial) + [
            digest(trial.adb('exec-out', 'cat', BOX + name)) for name in others]

    before = protected()
    banner = ('ANDND ' + new.stem[6:] + ' ready',)
    context = ('ANDND', 'update this app')
    trial.push(new, BOX)
    trial.find('Update', context=banner, tap=True, attempts=15)
    trial.tap('Cancel', installer, context)
    trial.find('Update', context=banner, attempts=10)
    trial.assert_installed(old)
    require(protected() == before and trial.adb('exec-out', 'cat', BOX + new.name) == new.read_bytes(),
            'Cancellation changed the installer or a saved decision')
    print('PASS cancelled at Android installer with retained access, unchanged installer and saves', flush=True)
    trial.tap('Update', context=banner)
    trial.tap('Update', installer, context)
    for _ in range(40):
        try:
            trial.assert_installed(new)
            break
        except (RuntimeError, subprocess.CalledProcessError):
            time.sleep(.5)
    trial.assert_installed(new)
    top = next((s for s in trial.shell('dumpsys', 'activity', 'activities').splitlines()
                if 'topResumedActivity' in s), '')
    if 'InstallSuccess' in top:
        trial.tap('Open', installer, ('ANDND', 'App installed.'))
    trial.launch()
    for _ in range(40):
        if new.name not in trial.list_files(BOX):
            break
        time.sleep(.5)
    require(new.name not in trial.list_files(BOX) and protected() == before, 'Unexpected cleanup or save change')
    print('PASS verified installer replacement, removed completed APK and retained unrelated documents')
    print('PASS original Bell Lane and adventure generations unchanged', *before[:4])


def main():
    phase, serial, old, new, *extra = sys.argv[1:]
    old, new = Path(old), Path(new)
    if phase == 'carry' and not extra:
        return carry(Trial(serial, old, new), old, new)
    require((old.name, new.name) in [('ANDND-0.14.apk', 'ANDND-0.15.apk'),
                                    ('ANDND-0.15.apk', 'ANDND-0.16.apk')], 'Wrong version pair')
    trial = Trial(serial, old, new)
    trial.assert_installed(old)
    require(len(set(trial.saves())) == 2, 'Prepare both quest generations first')
    if phase == 'prepare' and len(extra) == 1:
        prepare(trial, old, new, Path(extra[0]))
    elif phase == 'install' and not extra:
        prior = adventure_saves(trial) if old.name == 'ANDND-0.15.apk' else None
        files = ('ANDND-0.18.apk', 'ANDND-0.19.apk', 'test-play.json')
        before = [trial.adb('exec-out', 'cat', BOX + name) for name in files]
        require(all(name in trial.list_files(BOX) for name in files), 'Run prepare first')
        run_path(str(HERE / 'android-bell-install.py'))['check'](serial, old, new)
        require(before == [trial.adb('exec-out', 'cat', BOX + name) for name in files],
                'Upgrade touched unrelated records')
        print('PASS retained the JSON sample, incomplete file and untrusted installer')
        if prior is not None:
            require(adventure_saves(trial) == prior, 'Update changed a campaign generation')
            print('PASS both campaign generations unchanged across Android installation', *prior)
    else:
        raise ValueError('Expected prepare or install')


if __name__ == '__main__':
    main()
