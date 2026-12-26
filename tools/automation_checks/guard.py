#!/usr/bin/env python3
"""Honor one run's PAUSE and TIMING markers for a single authorized disposable test."""
import argparse
import math
import os
from pathlib import Path
import signal
import subprocess
import sys
import threading
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from automation import ROOT, slug


def guard(folder, command, interval=0.25, *, timeout=None, stdout=None, stderr=None,
          cwd=None, env=None):
    """Run a disposable fixture in its own group. Suspended time is free.

    Return 75 on a hold, 124 on timeout, or the usual shell exit code.
    Only the main thread can handle signals directed at this supervisor.
    """
    if not math.isfinite(interval) or interval <= 0 or (
            timeout is not None and (not math.isfinite(timeout) or timeout <= 0)):
        raise ValueError('Expected positive finite seconds')
    folder = Path(folder)
    # Never infer a missing run to be clear. A dangling marker also means hold.
    def gate():
        if not folder.is_dir() or folder.is_symlink() or os.path.lexists(folder/'PAUSE'):
            return 'pause'
        if os.path.lexists(folder/'TIMING'):
            return 'timing'
        return 'clear'

    if gate() != 'clear':
        return 75
    interrupted = None
    handlers = {}

    def end(signum, _frame):
        # Never interrupt Popen or cleanup before the entire group is safe.
        nonlocal interrupted
        if interrupted is None:
            interrupted = 128 + signum

    def exited():
        # Keep the leader's PID reserved until the last group signal. poll()
        # and wait() both reap it, allowing that group ID to be reused.
        return os.waitid(os.P_PID, child.pid, os.WEXITED | os.WNOHANG | os.WNOWAIT) is not None

    def notify(sig):
        # Only the child we launched and its own subprocesses. Never resume a peer.
        try:
            os.killpg(child.pid, sig)
        except ProcessLookupError:
            pass

    try:
        if threading.current_thread() is threading.main_thread():
            for sig in (signal.SIGTERM, signal.SIGINT, signal.SIGHUP):
                handlers[sig] = signal.signal(sig, end)
        if interrupted:
            return interrupted
        held = False
        remaining = timeout
        outcome = None
        child = subprocess.Popen(command, start_new_session=True, stdout=stdout,
                                 stderr=stderr, cwd=cwd, env=env)
        try:
            previous = time.monotonic()
            while not interrupted:
                state = gate()
                if state == 'pause':
                    outcome = 75
                    break
                if exited():
                    break
                now = time.monotonic()
                if remaining is not None and not held:
                    remaining -= now - previous
                    if remaining <= 0:
                        outcome = 124
                        break
                previous = now
                timing = state == 'timing'
                if held != timing:
                    notify(signal.SIGSTOP if timing else signal.SIGCONT)
                    held = timing
                time.sleep(interval if held or remaining is None else min(interval, remaining))
        finally:
            try:
                if not exited():
                    notify(signal.SIGTERM)
                    if held:
                        notify(signal.SIGCONT)
                    deadline = time.monotonic() + 2
                    while not exited() and time.monotonic() < deadline:
                        time.sleep(.01)
            finally:
                # A successful wait for the leader says nothing about a
                # grandchild ignoring TERM, including after a normal exit.
                notify(signal.SIGKILL)
                code = child.wait()
        return interrupted or outcome or (code if code >= 0 else 128 - code)
    finally:
        for sig, handler in handlers.items():
            signal.signal(sig, handler)


def cli():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--timeout', type=float, help='Active seconds allowed, excluding TIMING holds')
    parser.add_argument('run',type=slug,help='Known project handoff folder under private/')
    parser.add_argument('command',nargs=argparse.REMAINDER,help='Explicit existing offline test, no shell')
    args = parser.parse_args()
    if not args.command:
        parser.error('Supply one authorized offline test command')
    if args.timeout is not None and (not math.isfinite(args.timeout) or args.timeout <= 0):
        parser.error('Expected positive finite seconds')
    code = guard(ROOT / 'private' / args.run, args.command, timeout=args.timeout)
    if code==75:
        print('Fixture deferred or paused. No retry.',file=sys.stderr)
    return code


if __name__=='__main__':
    raise SystemExit(cli())
