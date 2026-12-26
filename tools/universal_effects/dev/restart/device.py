"""Boot only a new, disposable emulator. No provision to target an attached device."""
from contextlib import contextmanager
from pathlib import Path
import secrets
import socket
import subprocess as sp
import time

ROOT = Path(__file__).resolve().parents[4]
SDK = ROOT / 'private/phone/sdk'
ADB = SDK / 'platform-tools/adb'
EMU = SDK / 'emulator/emulator'
IMAGE = 'system-images/android-35/google_apis/x86_64'



def require(ok, why):
    if not ok:
        raise RuntimeError(why)


def ports():
    with socket.socket() as control:
        control.bind(('127.0.0.1', 0))
        for port in range(5554, 5586, 2):
            with socket.socket() as c, socket.socket() as a:
                try:
                    c.bind(('127.0.0.1', port))
                    a.bind(('127.0.0.1', port+1))
                    return port, control.getsockname()[1]
                except OSError:
                    pass
    raise RuntimeError('no free emulator pair')


class Device:
    def __init__(self, wd, gpu):
        self.gpu=gpu
        self.wd = wd
        self.identity = 'Effects74' + secrets.token_hex(6)
        self.port, self.server = ports()
        self.serial = 'emulator-' + str(self.port)
        self.emu = self.bridge = None
        # Nothing under a normal Android home is reused, even the adb key.
        self.env = dict(PATH='/usr/bin:/bin', LANG='C.UTF-8', HOME=str(wd), TMPDIR=str(wd/'tmp'),
                        XDG_CONFIG_HOME=str(wd/'config'), XDG_CACHE_HOME=str(wd/'cache'),
                        XDG_RUNTIME_DIR=str(wd/'runtime'), XDG_DATA_HOME=str(wd/'data'),
                        ANDROID_AVD_HOME=str(wd/'avd'), ANDROID_USER_HOME=str(wd/'.android'),
                        ANDROID_EMULATOR_HOME=str(wd/'.android'), ANDROID_HOME=str(SDK),
                        ANDROID_SDK_ROOT=str(SDK), ANDROID_ADB_SERVER_PORT=str(self.server),
                        ADB_LOCAL_TRANSPORT_MAX_PORT=str(self.port+1), ADB_MDNS_AUTO_CONNECT='0',
                        LP_NUM_THREADS='4', LIBGL_ALWAYS_SOFTWARE='1', EGL_PLATFORM='surfaceless')
        self.live = False
        self.transport = None

    def adb(self, *args, timeout=25, wait=True):
        require(self.bridge.poll() is None and self.emu.poll() is None, 'emulator or bridge stopped')
        selector = ['-t',self.transport] if self.transport else ['-s',self.serial]
        proc = sp.Popen([ADB, '-P', str(self.server), *selector, *map(str,args)],
                        env=self.env, cwd=self.wd, stdout=sp.PIPE, stderr=sp.STDOUT)
        if not wait:
            return proc
        try:
            data = proc.communicate(timeout=timeout)[0]
        except sp.TimeoutExpired:
            proc.kill()
            proc.wait()
            raise
        require(proc.returncode == 0, 'bridge '+str(args[0])+': '+data[-360:].decode(errors='replace'))
        return data

    def shell(self, *args):
        require(self.live, 'unverified emulator')
        return self.adb('shell', *args).decode().strip()

    def boot(self, log):
        for name in ('tmp','avd','.android','runtime','config','cache','data'):
            (self.wd/name).mkdir(mode=0o700)
        d = self.wd/'avd'/(self.identity+'.avd')
        d.mkdir()
        (d.parent/(self.identity+'.ini')).write_text('avd.ini.encoding=UTF-8\npath='+str(d)+'\ntarget=android-35\n')
        (d/'config.ini').write_text(f"""AvdId={self.identity}
avd.ini.displayname={self.identity}
abi.type=x86_64
tag.id=google_apis
tag.display=Google APIs
image.sysdir.1={IMAGE}/
hw.cpu.arch=x86_64
hw.cpu.ncore=4
hw.ramSize=3072
hw.lcd.width=780
hw.lcd.height=1688
hw.lcd.density=320
hw.gpu.enabled=yes
hw.gpu.mode={self.gpu}
hw.gsmModem=no
hw.keyboard=yes
hw.sdCard=no
hw.audioInput=no
disk.dataPartition.size=2G
fastboot.forceColdBoot=yes
showDeviceFrame=no
""")
        self.bridge = sp.Popen([ADB, '-L', 'tcp:'+str(self.server), 'server', 'nodaemon'],
                               env=self.env, cwd=self.wd, stdout=log, stderr=sp.STDOUT)
        until = time.monotonic()+8
        while True:
            require(self.bridge.poll() is None and time.monotonic()<until, 'isolated bridge did not start')
            try:
                with socket.create_connection(('127.0.0.1',self.server),timeout=1):
                    break
            except OSError:
                time.sleep(.2)
        command = [str(EMU), '-avd', self.identity, '-port', str(self.port), '-no-window',
                   '-no-snapshot', '-no-boot-anim', '-no-audio', '-no-metrics', '-accel', 'on',
                   '-show-kernel', '-gpu', self.gpu, '-camera-back', 'none',
                   '-camera-front', 'none', '-timezone', 'America/Denver', '-dns-server', '127.0.0.1',
                   '-prop', 'qemu.dev74='+self.identity]
        self.emu = sp.Popen(command, env=self.env, cwd=self.wd, stdin=sp.DEVNULL, stdout=log, stderr=sp.STDOUT)
        end = time.monotonic()+155
        while time.monotonic()<end:
            require(b'Could not start renderer' not in Path(log.name).read_bytes()[-16000:], 'renderer failed')
            require(self.bridge.poll() is None, 'bridge stopped before boot')
            require(self.emu.poll() is None, 'early exit (emulator %s)'%self.emu.returncode)
            try:
                if self.adb('shell','getprop','sys.boot_completed',timeout=4).strip()==b'1':
                    break
            except (RuntimeError,sp.TimeoutExpired):
                pass
            time.sleep(1)
        else:
            raise RuntimeError('isolated transport not ready')
        # Bind every command to this transport. A reconnect cannot inherit it.
        devices = sp.check_output([ADB, '-P',str(self.server),'devices','-l'], cwd=self.wd, env=self.env, timeout=5)
        ids = [v.split(b':')[1].decode() for row in devices.splitlines() if row.split()[:2]==[self.serial.encode(),b'device']
               for v in row.split() if v.startswith(b'transport_id:')]
        require(len(ids)==1 and ids[0].isdigit(), 'unknown transport')
        self.transport = ids[0]
        prop = lambda k:self.adb('shell','getprop',k).decode().strip()
        require(self.adb('get-serialno').decode().strip()==self.serial and '1' in (prop('ro.boot.qemu'),prop('ro.kernel.qemu'))
                and self.identity in (prop('qemu.dev74'), prop('ro.boot.qemu.avd_name'))
                and prop('ro.build.version.sdk')=='35', 'wrong emulator identity')
        require(prop('sys.boot_completed')=='1','boot changed')
        self.live = True
        self.shell('cmd','connectivity','airplane-mode','enable')
        self.shell('svc','wifi','disable')
        self.shell('svc','data','disable')
        require(self.shell('settings','get','global','airplane_mode_on')=='1', 'expected offline emulator')
        self.shell('wm','dismiss-keyguard')
        self.shell('settings','put','system','screen_off_timeout','1200000')
        require(not self.shell('pm','list','packages','io.joey.andnd'), 'device was not blank')
        return self

    def close(self):
        if self.live:
            try:
                self.adb('emu','kill',timeout=8)
            except (RuntimeError, sp.SubprocessError):
                pass
        for p in (self.emu, self.bridge):
            if p and p.poll() is None:
                if p is self.bridge or not self.live:
                    p.terminate()
                try:
                    p.wait(timeout=12)
                except sp.TimeoutExpired:
                    p.terminate()
                    try:
                        p.wait(timeout=8)
                    except sp.TimeoutExpired:
                        p.kill()
                        p.wait()


@contextmanager
def isolated(wd, out, result):
    # Environment discovery only. Once boot succeeds, never repeat an install or a decision.
    attempts = result['boot'] = []
    for gpu in ('software','swangle','swiftshader'):
        folder=wd/gpu
        folder.mkdir()
        device = Device(folder,gpu)
        with (out/('emulator-'+gpu+'.log')).open('xb') as log:
            try:
                try:
                    device.boot(log)
                except RuntimeError as error:
                    attempts.append(dict(gpu=gpu,failure=str(error)[:125]))
                    if (device.live or not device.bridge or device.bridge.poll() is not None
                        or not str(error).startswith(('renderer failed','early exit'))):
                        raise
                    continue
                attempts.append(dict(gpu=gpu,ready=True))
                yield device
                return
            finally:
                device.close()
    raise RuntimeError('no usable headless renderer')
