"""Exercise disposable groups. No timing marker in the actual project changes."""
import ctypes
import os
from pathlib import Path
import signal
import subprocess
import sys
from tempfile import TemporaryDirectory
from time import sleep, monotonic
from threading import Thread

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools/automation_checks'))
from guard import guard


def until(condition):
    deadline=monotonic()+3
    while not condition():
        if monotonic()>deadline:
            raise TimeoutError('Disposable timing check')
        sleep(.01)


with TemporaryDirectory() as tmp:
    root=Path(tmp)
    timing,pause,beat=[root/n for n in ('TIMING','PAUSE','beat')]
    command=[sys.executable,'-B','-c',
             'from time import sleep\nimport sys\nwith open(sys.argv[1],"ab",0) as f:\n'
             ' for _ in range(600):\n  f.write(b"x");sleep(.01)', str(beat)]
    assert guard(root/'missing',command)==75
    for marker in (timing,pause):
        marker.touch()
        assert guard(root,command)==75 and not beat.exists()
        marker.unlink()
    result=[]
    thread=Thread(target=lambda:result.append(guard(root,command,.01,timeout=.6)))
    thread.start()
    try:
        until(lambda:beat.exists() and beat.stat().st_size>2)
        timing.touch()
        sleep(.12)
        held=beat.stat().st_size
        sleep(.62)  # Longer than the entire active time allowance.
        assert beat.stat().st_size==held and thread.is_alive()
        timing.unlink()
        until(lambda:beat.stat().st_size>held)
        assert thread.is_alive()
        timing.touch()
        sleep(.08)
    finally:
        pause.touch()
        thread.join(4)
    assert result==[75]
    timing.unlink()
    pause.unlink()
    assert guard(root,[sys.executable,'-B','-c','raise SystemExit(7)'],.01)==7
    assert guard(root,command,.01,timeout=.08)==124


# On Linux collect only the known orphan from our own disposable fixture,
# even on a workstation whose PID 1 does not reap abandoned helpers.
if sys.platform.startswith('linux'):
    PR_SET_CHILD_SUBREAPER=36
    if ctypes.CDLL(None).prctl(PR_SET_CHILD_SUBREAPER,1,0,0,0):
        raise OSError('Cannot collect disposable grandchildren')

fixture="""
import os, signal, sys, time
from pathlib import Path
if not os.fork():
    signal.signal(signal.SIGTERM,signal.SIG_IGN)
    print(os.getpid(),os.getpgrp(),flush=True)
    print(os.environ['CASE'],file=sys.stderr,flush=True)
    Path('ready').touch()
    time.sleep(5)
    os._exit(9)
for _ in range(200):
    if Path('ready').exists():
        break
    time.sleep(.01)
else:
    raise SystemExit(8)
case=os.environ['CASE']
if case=='exit':
    raise SystemExit(7)
if case=='signal' and os.getppid()==int(os.environ['SUPERVISOR']):
    os.kill(int(os.environ['SUPERVISOR']),signal.SIGTERM)
time.sleep(5)
"""


def check_tree(case,expected):
    with TemporaryDirectory() as tmp:
        root=Path(tmp)
        prior=signal.getsignal(signal.SIGTERM)
        suspended=[]
        def pause_suspended():
            try:
                until(lambda:(root/'ready').exists())
                _,group=map(int,(root/'out').read_text().split())
                (root/'TIMING').touch()
                until(lambda:os.waitid(os.P_PID,group,os.WNOHANG|os.WSTOPPED|os.WNOWAIT))
                suspended.append(group)
            finally:
                (root/'PAUSE').touch()
        if case=='pause':
            pauser=Thread(target=pause_suspended)
            pauser.start()
        with (root/'out').open('wb') as out,(root/'err').open('wb') as err:
            code=guard(root,[sys.executable,'-B','-c',fixture],.01,timeout=2,
                       cwd=root,env={'CASE':case,'SUPERVISOR':str(os.getpid())},stdout=out,stderr=err)
        if case=='pause':
            pauser.join()
        pid,group=map(int,(root/'out').read_text().split())
        assert pid!=group and group!=os.getpgrp()
        if sys.platform.startswith('linux'):
            # The leader exits on TERM or on its own. Require SIGKILL on the
            # resistant helper and reap it even if the guard regresses.
            try:
                until(lambda:os.waitid(os.P_PID,pid,os.WNOHANG|os.WEXITED|os.WNOWAIT))
            except TimeoutError:
                try:
                    os.kill(pid,signal.SIGKILL)
                except ProcessLookupError:
                    pass
                os.waitpid(pid,0)
                raise
            _,status=os.waitpid(pid,0)
            assert os.waitstatus_to_exitcode(status)==-signal.SIGKILL
        if case=='pause':
            assert suspended==[group]
        assert (root/'err').read_text().strip()==case
        assert signal.getsignal(signal.SIGTERM)==prior
        assert code==expected,(case,code)


with subprocess.Popen([sys.executable,'-B','-c','import time;time.sleep(10)'],
                      start_new_session=True) as peer:
    try:
        for case,expected in [('pause',75),('exit',7),('signal',143)]:
            check_tree(case,expected)
            assert peer.poll() is None
    finally:
        peer.terminate()
print('PASS launch gates, suspend/resume, active timeout, pause, parent signal, group cleanup and peer isolation')
