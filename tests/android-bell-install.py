"""Check one visible upgrade on the disposable API 35 emulator after android-bell.cjs.
The earlier cleanup preflight must have granted the fresh Documents/ANDND folder.
Only a temporary emulator with the expected test signing fingerprint may be used.
"""
import hashlib
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as XML
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP = 'io.joey.briarwick'
FOLDER = '/sdcard/Documents/ANDND/'
ADB = Path(os.environ['ANDROID_HOME']) / 'platform-tools/adb'


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def check(serial, old, new):
    require(re.fullmatch('emulator-[0-9]{4,5}',serial), 'Expected test emulator')
    subprocess.run(['bash', ROOT/'tests/android-emulator.sh', '--check', old, new], check=True)

    def adb(*args):
        return subprocess.run([ADB,'-s',serial,*args],check=True,capture_output=True,timeout=30).stdout

    def shell(*args):
        return adb('shell', *args).decode().strip()

    def installed():
        base = shell('pm','path',APP).removeprefix('package:')
        return adb('exec-out','cat',base)

    require(shell('getprop','ro.kernel.qemu')=='1', 'Not an emulator')
    require(shell('getprop','ro.build.version.sdk')=='35', 'Expected API 35')
    require(shell('settings','get','global','airplane_mode_on')=='1', 'Expected airplane mode')
    require(adb('emu','avd','name').splitlines()[0].startswith(b'ANDND_TEST_'), 'Wrong emulator')
    require(installed()==old.read_bytes(), 'Installed test fixture differs')
    require(re.fullmatch(r'ANDND-[0-9]+(?:[.][0-9]+){1,3}[.]apk',new.name), 'Expected versioned test APK')
    files = set(shell('ls','-1',FOLDER).splitlines())
    require('keep-trial.txt' in files and 'ANDND-0.0.0.0.apk' in files and new.name not in files,
            'Use the folder from the isolated android-trials.py cleanup check')
    def unrelated():
        return [hashlib.sha256(adb('exec-out','cat',FOLDER+n)).hexdigest()
                for n in ('keep-trial.txt','ANDND-0.0.0.0.apk')]
    def saves():
        return [hashlib.sha256(adb('exec-out','run-as',APP,'cat','files/bell-lane-'+i+'.json')).hexdigest()
                for i in ('0','1')]
    prior_files = unrelated()
    prior_saves = saves()
    adb('push',str(new),FOLDER+new.name)

    def controls():
        tree = adb('exec-out','uiautomator','dump','/dev/tty').partition(b'</hierarchy>')
        if not tree[1]:
            return []
        return [(n.get('package'),n.get('text') or n.get('content-desc') or '',n.get('bounds'))
                for n in XML.fromstring(tree[0]+tree[1]).iter('node')]

    settings = 'com.android.settings'
    package_names = {'com.google.android.packageinstaller','com.android.packageinstaller'}
    banner = 'ANDND '+new.stem[6:]+' ready'
    def button(label,packages,expected,activate=True):
        for _ in range(10):
            nodes = controls()
            for who,text,box in nodes:
                if who not in packages or text!=label:
                    continue
                require(all(any(s in t and w==who for w,t,_ in nodes) for s in expected),
                        'Unexpected confirmation screen')
                print('PASS emulator UI',who,label,flush=True)
                if activate:
                    x,y,a,b = map(int,re.findall(r'-?\d+',box))
                    require(x>=0 and y>=0 and a>x and b>y, 'Off-screen control')
                    shell('input','tap',str((x+a)//2),str((y+b)//2))
                    time.sleep(.7)
                return
            time.sleep(.4)
        raise RuntimeError('Missing '+label+str([(w,t[:60]) for w,t,_ in nodes if t][:22]))

    button('Update',{APP},[banner])
    button('Allow from this source',{settings},['ANDND','Install unknown apps'],False)
    shell('input','keyevent','BACK')
    button('Update',{APP},[banner],False)
    require(installed()==old.read_bytes() and saves()==prior_saves, 'Cancellation changed game')
    require(adb('exec-out','cat',FOLDER+new.name)==new.read_bytes(), 'Cancellation deleted installer')
    print('PASS cancelling the installation preserves the APK and both quest slots',flush=True)
    button('Update',{APP},[banner])
    button('Allow from this source',{settings},['ANDND','Install unknown apps'])
    shell('input','keyevent','BACK')
    button('Update',package_names,['ANDND','Cancel','update this app'])
    for _ in range(40):
        if installed()==new.read_bytes():
            break
        time.sleep(.5)
    require(installed()==new.read_bytes(),'Replacement missing')
    shell('am','start','-W','-n',APP+'/.MainActivity')
    for _ in range(40):
        if new.name not in shell('ls','-1',FOLDER).splitlines():
            break
        time.sleep(.5)
    require(new.name not in shell('ls','-1',FOLDER).splitlines(),'Installer still present')
    require(unrelated()==prior_files, 'Unrelated or mislabeled content changed')
    require(saves()==prior_saves,'Upgrade changed a saved decision')
    print('PASS signed upgrade byte match, current installer cleanup and both quest slots intact')
    print('PASS unrelated and mislabeled documents retained')


if __name__=='__main__':
    check(sys.argv[1],Path(sys.argv[2]),Path(sys.argv[3]))
