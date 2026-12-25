"""Optional second half of the offline test on a fresh disposable API 35 AVD.

Use after android-emulator.sh --disposable. Pass the same OLD and NEW test APKs.
Only the fresh ANDND test folder on the named AVD may be granted. The test fixture
stays on that AVD until the development environment discards the emulator.
"""
from pathlib import Path
import argparse
import os
import re
import subprocess
import time
import xml.etree.ElementTree as XML

APP = 'io.joey.briarwick'
ROOT = Path(__file__).resolve().parents[1]
FOLDER = '/sdcard/Documents/ANDND/'
FIXTURE = b'Keep this unrelated trial document.\n'


def need(ok, message):
    if not ok:
        raise RuntimeError(message)


def run(serial, old, new, stage):
    need(re.fullmatch('emulator-[0-9]{4,5}', serial), 'Use a disposable emulator.')
    subprocess.run(['bash', str(ROOT / 'tests/android-emulator.sh'), '--check', old, new], check=True)
    binary = Path(os.environ['ANDROID_HOME']) / 'platform-tools/adb'

    def adb(*args, content=None):
        return subprocess.run([binary, '-s', serial, *args], input=content,
                              capture_output=True, check=True, timeout=25).stdout

    def shell(*args):
        return adb('shell', *args).decode().strip()

    need(shell('getprop','ro.kernel.qemu') == '1', 'QEMU only')
    need(adb('emu','avd','name').splitlines()[0].startswith(b'ANDND_TEST_'), 'Wrong AVD')
    need(shell('getprop','ro.build.version.sdk') == '35', 'Use API 35')
    need(shell('settings','get','global','airplane_mode_on') == '1', 'Offline test only')
    installed = shell('pm','path',APP).removeprefix('package:')
    need(adb('exec-out','cat',installed) == new.read_bytes(), 'Installed test build differs')
    need(re.fullmatch(r'ANDND-[0-9]+(?:\.[0-9]+){1,3}\.apk',new.name),'Unexpected test filename')
    need(re.fullmatch(r'ANDND-[0-9]+(?:\.[0-9]+){1,3}\.apk',old.name)
         and old.name != new.name, 'Distinct versioned installers required')

    def elements():
        full = adb('exec-out','uiautomator','dump','/dev/tty').partition(b'</hierarchy>')
        if not full[1]:
            return []
        return list(XML.fromstring(full[0]+full[1]).iter('node'))

    def match(labels, packages=(APP,), tap=False, context=None):
        if isinstance(labels,str):
            labels = [labels]
        for _ in range(4):
            nodes = elements()
            values = [(n,(n.get('text') or n.get('content-desc') or '')) for n in nodes]
            for node,text in values:
                if node.get('package') not in packages or text.casefold() not in [s.casefold() for s in labels]:
                    continue
                if context:
                    need(context([s for _,s in values if s]), 'Unexpected picker location or access request')
                if tap:
                    x,y,a,b = map(int,re.findall(r'-?\d+',node.get('bounds')))
                    need(a>x and b>y and y>=0, 'Control outside screen')
                    shell('input','tap',str((x+a)//2),str((y+b)//2))
                    time.sleep(.4)
                return
        raise RuntimeError('Expected '+str(labels)+' on test device. Visible '+str([v[:80] for _,v in values if v][:28]))

    def press(label):
        match(label,tap=True)

    if stage in ['all','cleanup']:
        # Stage only inert, disposable originals. No foreign file may be overwritten.
        files = shell('ls','-1',FOLDER).splitlines()
        need(set(files) <= {'ANDND updates.txt'},'Requires a fresh app-created document folder')
        keep = FOLDER+'keep-trial.txt'
        mislabeled = FOLDER+'ANDND-0.0.0.0.apk'
        need(mislabeled not in (FOLDER+old.name, FOLDER+new.name), 'Unexpected fixture collision')
        duplicate = old.stem+' (1).apk'
        redundant = {old.name, new.name, duplicate}
        adb('shell','-T','cat > '+keep,content=FIXTURE)
        adb('push',str(old),FOLDER+old.name)
        adb('push',str(old),FOLDER+duplicate)
        adb('push',str(old),mislabeled)
        adb('push',str(new),FOLDER+new.name)
        match('Set up',tap=True)
        picker = ('com.google.android.documentsui','com.android.documentsui')
        match('Use this folder',picker,True,lambda rows:'ANDND' in rows and new.name in rows and 'keep-trial.txt' in rows)
        match('Allow',picker+('android',),True,lambda rows:any(row.count('ANDND')>=2 for row in rows))
        for _ in range(20):
            if redundant.isdisjoint(shell('ls','-1',FOLDER).splitlines()):
                break
            time.sleep(.6)
        need(redundant.isdisjoint(shell('ls','-1',FOLDER).splitlines()),'Redundant installer still present')
        need(adb('exec-out','cat',keep)==FIXTURE, 'Unrelated file changed')
        need(adb('exec-out','cat',mislabeled)==old.read_bytes(), 'Mislabeled file changed')
        print('PASS installed, old and duplicate APK cleanup. Other documents intact.',flush=True)

    if stage in ['all','battle']:
        press('Pause and settings')
        press('Lantern trials')
        press('Begin practice')
        press('Solo trial')
        press('Guard')
        match('End turn',tap=True)
        match('Play next action')
        shell('am','force-stop',APP)
        shell('am','start','-W','-n',APP+'/.MainActivity')
        match('Play next action')
        match('Wisp 1')
        print('PASS active trial and actor recovered after process death',flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--disposable',required=True)
    parser.add_argument('old',type=Path)
    parser.add_argument('new',type=Path)
    parser.add_argument('--stage', choices=['all','cleanup','battle'],default='all')
    args=parser.parse_args()
    run(args.disposable,args.old,args.new,args.stage)
