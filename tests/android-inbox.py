"""Offline Android update recovery, using only disposable debug-signed fixtures.

Start a fresh test AVD and launch the archived 0.7 game with a test signer.
Use the environment in android-emulator.sh and set BELL_QA_SHOTS for screenshots.
Pass the emulator serial, then 0.7, 0.8 and three higher test versions of 0.8.
Before running, dismiss the Android full-screen hint if it appears.
"""
from pathlib import Path
import hashlib
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as XML
import zipfile

ROOT = Path(__file__).resolve().parents[1]
APP = 'io.joey.briarwick'
PICKER = {'com.google.android.documentsui', 'com.android.documentsui'}
INSTALL = {'com.google.android.packageinstaller', 'com.android.packageinstaller'}
SETTINGS = {'com.android.settings'}
BOX = '/sdcard/Documents/ANDND/'
DOWNLOAD = '/sdcard/Download/'
SDK = Path(os.environ['ANDROID_HOME'])
SHOTS = os.getenv('BELL_QA_SHOTS')


def require(ok, msg):
    if not ok:
        raise RuntimeError(msg)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def verify(a, b):
    subprocess.run(['bash', ROOT / 'tests/android-emulator.sh', '--check', a, b], check=True)


class Trial:
    def __init__(self, serial, *apks):
        require(re.fullmatch('emulator-[0-9]{4,5}', serial), 'Specify the disposable emulator')
        self.serial = serial
        for a, b in zip(apks, apks[1:]):
            verify(a, b)
        for p in apks:
            info = subprocess.check_output([SDK / 'build-tools/35.0.0/aapt2', 'dump', 'badging', p]).decode()
            require(re.fullmatch(r'ANDND-[0-9]+(?:[.][0-9]+){1,3}[.]apk', p.name)
                    and "versionName='" + p.stem[6:] + "'" in info and 'application-debuggable' in info,
                    'Use versioned test-only builds')
        require(self.shell('getprop', 'ro.kernel.qemu') == '1', 'QEMU required')
        require(self.adb('emu', 'avd', 'name').splitlines()[0].startswith(b'ANDND_TEST_'), 'Wrong AVD')
        require(self.shell('getprop', 'ro.build.version.sdk') == '35', 'Use API 35')
        require(self.shell('settings', 'get', 'global', 'airplane_mode_on') == '1', 'Airplane mode required')
        print('PASS emulator identity, airplane mode, API 35 and disposable signer')

    def adb(self, *args, content=None):
        return subprocess.run([SDK / 'platform-tools/adb', '-s', self.serial, *args],
                              input=content, capture_output=True, check=True, timeout=40).stdout

    def shell(self, *args):
        return self.adb('shell', *args).decode().strip()

    def assert_installed(self, apk):
        path = self.shell('pm', 'path', APP).removeprefix('package:')
        require(self.adb('exec-out', 'cat', path) == apk.read_bytes(), 'Unexpected installed fixture')

    def launch(self):
        self.shell('am', 'start', '-W', '-n', APP + '/.MainActivity')

    def list_files(self, folder):
        return set(self.shell('ls', '-1', folder).splitlines())

    def push(self, apk, folder):
        require(apk.name not in self.list_files(folder), 'Fixture file exists')
        self.adb('push', apk, folder + apk.name)
        require(self.adb('exec-out', 'cat', folder + apk.name) == apk.read_bytes(), 'Transfer mismatch')

    def saves(self):
        return [digest(self.adb('exec-out', 'run-as', APP, 'cat', 'files/bell-lane-' + n + '.json'))
                for n in ('0', '1')]

    def shot(self, name):
        if SHOTS:
            Path(SHOTS).mkdir(parents=True, exist_ok=True)
            (Path(SHOTS) / ('android-' + name + '.png')).write_bytes(self.adb('exec-out', 'screencap', '-p'))

    def read(self):
        xml = self.adb('exec-out', 'uiautomator', 'dump', '/dev/tty').partition(b'</hierarchy>')
        if not xml[1]:
            return []
        return [(n.get('package'), n.get('text') or n.get('content-desc') or '', n.get('bounds'))
                for n in XML.fromstring(xml[0] + xml[1]).iter('node') if n.get('enabled') == 'true'
                or n.get('resource-id', '').endswith(':id/breadcrumb_text')]

    def find(self, label, packages=(APP,), context=(), tap=False, shot=None, attempts=6):
        for _ in range(attempts):
            nodes = self.read()
            for who, text, bounds in nodes:
                if who not in packages or text.casefold() != label.casefold():
                    continue
                view = '\n'.join(t for w, t, _ in nodes if w in packages)
                if not all(s.casefold() in view.casefold() for s in context):
                    continue
                if shot:
                    self.shot(shot)
                if tap:
                    x, y, x2, y2 = map(int, re.findall(r'-?\d+', bounds))
                    require(x >= 0 and y >= 0 and x2 > x and y2 > y, 'Off-screen control')
                    self.shell('input', 'tap', str((x + x2) // 2), str((y + y2) // 2))
                    time.sleep(.4)
                return view
            time.sleep(.35)
        self.shot('failure')
        raise RuntimeError('Expected ' + label + ' within ' + str(context) + '. Saw ' +
                           str([(w, t[:180]) for w, t, _ in nodes if t][:22]))

    def tap(self, label, packages=(APP,), context=(), shot=None):
        return self.find(label, packages, context, tap=True, shot=shot)

    def grant(self):
        self.tap('Use this folder', PICKER, ('ANDND', 'ANDND updates.txt'))
        self.tap('Allow', PICKER | {'android'}, ('ANDND', 'access'))

    def updates(self):
        self.tap('Pause')
        self.tap('Local updates', context=('Resume',))

    def prepare(self, old):
        self.assert_installed(old)
        require(self.list_files(BOX) <= {'ANDND updates.txt'} and not self.list_files(DOWNLOAD),
                'Use a fresh test profile')
        if any(w == 'android' and t == 'Viewing full screen' for w, t, _ in self.read()):
            self.tap('Got it', {'android'}, ('Viewing full screen',))
        self.tap('Set up')
        self.grant()
        self.tap('Talk to Mara')
        self.tap('I’ll go look for him.')
        self.find('Follow trail')
        require(len(set(self.saves())) == 2, 'Expected two different saves')
        print('PASS 0.7 granted Documents/ANDND, accepted a quest and wrote both saves')

    def reproduce(self, old, candidate):
        self.assert_installed(old)
        saves = self.saves()
        self.push(candidate, DOWNLOAD)
        self.updates()
        self.tap('Check now', context=('Disconnect folder',))
        view = self.find('Resume')
        require(' ready' not in view and 'ready.apk' not in self.shell('run-as', APP, 'ls', 'no_backup'),
                '0.7 detected a file outside the watched folder')
        require(self.saves() == saves and candidate.name in self.list_files(DOWNLOAD), 'State changed')
        print('PASS reproduced 0.7 manual scan missing valid signed APK in Download with Documents/ANDND granted')
        self.adb('install', '-r', candidate)
        self.assert_installed(candidate)
        self.launch()
        self.find('Follow trail')
        require(saves == self.saves(), '0.7 to 0.8 upgrade changed the saved quest')
        print('PASS 0.7 to 0.8 in-place upgrade preserved both save slots and quest')
        self.updates()
        self.tap('Check now', context=('Installed 0.8', 'Documents/ANDND'))
        self.find('Select one APK', context=('Documents/ANDND', 'No ANDND installer here', 'Downloads'),
                  shot='empty')
        print('PASS empty manual scan shows watched path, installed version, Downloads and one-APK fallback')

    def manual(self, candidate, manual):
        self.tap('KDE Connect setup')
        self.tap('Back', context=('Match both folders', 'Share and receive', 'Documents/ANDND',
                                  'all incoming files'), shot='setup')
        self.push(manual, DOWNLOAD)
        self.tap('Select one APK')
        self.tap(manual.name, PICKER, (candidate.name,), shot='downloads')
        self.find('Update', context=('ANDND ' + manual.stem[6:] + ' ready',), shot='manual')
        print('PASS setup explanation and direct Downloads picker, selected APK appears in update banner')

    def consent(self, candidate, manual):
        saves = self.saves()
        title = 'ANDND ' + manual.stem[6:] + ' ready'
        self.tap('Update', context=(title,))
        self.find('Allow from this source', SETTINGS, ('ANDND', 'Install unknown apps'))
        self.shell('input', 'keyevent', 'BACK')
        self.find('Update', context=(title,))
        self.assert_installed(candidate)
        require(self.adb('exec-out', 'cat', DOWNLOAD + manual.name) == manual.read_bytes(), 'Source changed')
        require(self.saves() == saves, 'Consent cancellation changed saves')
        print('PASS cancel Android permission, installer retained, 0.8 and both saves intact')
        self.tap('Update', context=(title,))
        self.tap('Allow from this source', SETTINGS, ('ANDND', 'Install unknown apps'))
        self.shell('input', 'keyevent', 'BACK')
        self.tap('Update', INSTALL, ('ANDND', 'Cancel', 'update this app'))
        for _ in range(35):
            if self.shell('dumpsys', 'package', APP).find('versionName=' + manual.stem[6:]) != -1:
                break
            time.sleep(.5)
        self.assert_installed(manual)
        self.finish_update(candidate, manual, saves)

    def finish_update(self, candidate, manual, saves):
        self.tap('Open', INSTALL, ('ANDND', 'App installed.'), shot='installed')
        self.find('Follow trail')
        require(saves == self.saves(), 'Installer changed saved quest')
        require(manual.name not in self.list_files(DOWNLOAD), 'Selected APK remains')
        require(candidate.name in self.list_files(DOWNLOAD), 'Nonselected APK removed')
        print('PASS Android accepted replacement. Quest intact and only granted installer removed')

    def automatic(self, manual, auto):
        self.assert_installed(manual)
        self.find('Follow trail')
        saves = self.saves()
        target = BOX + auto.name
        require(auto.name not in self.list_files(BOX), 'Existing installer')
        payload = auto.read_bytes()

        def receive(content):
            self.adb('shell', '-T', 'cat > ' + target + ' && touch -t 202601020304.05 ' + target,
                     content=content)
            require(self.adb('exec-out', 'cat', target) == content, 'Transfer mismatch')
            return self.shell('stat', '-c', '%s:%Y', target)

        metadata = receive(bytes(len(payload)))
        time.sleep(14)
        require(' ready' not in self.find('Follow trail'), 'Incomplete transfer was staged')
        require('ready.apk' not in self.shell('run-as', APP, 'ls', 'no_backup'), 'Staged invalid data')
        require(receive(payload) == metadata, 'Fixture size or timestamp changed')
        title = 'ANDND ' + auto.stem[6:] + ' ready'
        self.find('Update', context=(title,), shot='automatic', attempts=11)
        require(self.adb('exec-out', 'run-as', APP, 'cat', 'no_backup/ready.apk') == payload,
                'Staged bytes differ')
        self.assert_installed(manual)
        require(saves == self.saves(), 'Automatic check changed saves')
        print('PASS foreground checks rejected an unfinished APK and then offered the completed file')
        print('PASS identical name, size and timestamp, full byte match, no manual refresh or auto-install')

    def finish_auto(self, manual, auto):
        title = 'ANDND ' + auto.stem[6:] + ' ready'
        saves = self.saves()
        self.tap('Update', context=(title,))
        self.tap('Update', INSTALL, ('ANDND', 'Cancel', 'update this app'))
        self.tap('Open', INSTALL, ('ANDND', 'App installed.'))
        self.assert_installed(auto)
        self.find('Follow trail')
        require(self.saves() == saves, 'Update changed the saved quest')
        require(auto.name not in self.list_files(BOX), 'Installer remains')
        print('PASS automatic banner opened Android installer, both saves preserved, cleanup completed')

    def disconnect(self):
        self.updates()
        prefs = 'shared_prefs/updates.xml'
        before = self.adb('exec-out', 'run-as', APP, 'cat', prefs)
        require(b'Documents%2FANDND' in before, 'Missing inbox grant')
        self.tap('Disconnect folder', context=('Documents/ANDND',))
        self.tap('Local updates')
        self.find('Select one APK', context=('No folder connected', 'Choose update folder',
                  'same folder as KDE Connect'), shot='disconnected')
        print('PASS no-grant menu shows one-file fallback and connection steps')
        self.shell('am', 'force-stop', APP)
        # Simulate a provider revoking access by restoring just the stale path after
        # the setting above released the permission. Never touch any game data.
        self.adb('shell', '-T', 'run-as ' + APP + ' sh -c "cat > ' + prefs + '"', content=before)
        time.sleep(1)
        self.launch()
        time.sleep(2)
        if not self.shell('pidof ' + APP + ' || true'):
            self.launch()
        self.find('Reconnect', context=('Update folder unavailable',), shot='revoked')
        print('PASS stale path with no Android permission exposes Reconnect')

    def parent(self, old, future):
        self.tap('Use this folder', PICKER, ('Files in Documents', 'ANDND'))
        self.tap('Allow', PICKER | {'android'}, ('ANDND', 'Documents', 'access'))
        self.find('Follow trail')
        saves = self.saves()
        sibling = '/sdcard/Documents/ANDND_TEST_UNRELATED/'
        require('ANDND_TEST_UNRELATED' not in self.list_files('/sdcard/Documents/'), 'Existing sibling')
        self.shell('mkdir', sibling)
        self.push(future, sibling)
        self.push(old, BOX)
        self.shell('sync')
        self.shell('am', 'force-stop', APP)
        time.sleep(1)
        self.launch()
        self.find('Follow trail')
        self.check_parent(old, future, saves, sibling)

    def check_parent(self, old, future, saves, sibling):
        self.updates()
        self.tap('Check now', context=('Documents and Documents/ANDND',))
        self.find('Select one APK', context=('Documents and Documents/ANDND', 'No newer signed version'),
                  shot='parent')
        require('ready.apk' not in self.shell('run-as', APP, 'ls', 'no_backup'), 'Read sibling file')
        self.tap('Cancel')
        self.tap('Resume')
        self.push(future, BOX)
        self.find('Update', context=('ANDND ' + future.stem[6:] + ' ready',), attempts=12)
        require(old.name in self.list_files(BOX), 'Parent grant pruned a prior installer')
        require(future.name in self.list_files(sibling), 'Sibling changed')
        require(self.saves() == saves, 'Parent scan changed quest')
        print('PASS parent Documents grant sees the ANDND child, ignores siblings and skips older file pruning')

if __name__ == '__main__':
    device, *paths = sys.argv[1:]
    packages = list(map(Path, paths))
    require(len(packages) == 5, 'Expected five disposable debug APKs')
    old, candidate, manual, auto, future = packages
    t = Trial(device, *packages)
    for fixture in packages:
        with zipfile.ZipFile(fixture) as archive:
            game = archive.read('assets/ANDND-Play.html')
        print('Fixture', fixture.name, 'game HTML', digest(game))
    t.prepare(old)
    t.reproduce(old, candidate)
    t.manual(candidate, manual)
    t.consent(candidate, manual)
    t.automatic(manual, auto)
    t.finish_auto(manual, auto)
    t.disconnect()
    t.tap('Reconnect')
    t.tap('Documents', PICKER, ('Files in ANDND',))
    t.parent(old, future)
