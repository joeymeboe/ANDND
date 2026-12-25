"""Foreground Ask DM launcher. Mount the one pinned KDE Connect phone on demand."""
import argparse
import os
from pathlib import Path
import re
import shutil
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from android import push


def shared(peer):
    if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}',peer):
        raise push.DeliveryError('Invalid paired device configuration.')
    push.require_peer(peer)
    root,folder,device = push.mounted_folder(peer)
    fd = push.open_directory(root,folder,device)
    try:
        try:
            os.mkdir('DM',0o700,dir_fd=fd)
        except FileExistsError:
            pass
        child = os.open('DM',os.O_DIRECTORY|os.O_NOFOLLOW|os.O_RDONLY,dir_fd=fd)
        try:
            if os.fstat(child).st_dev!=device or set(os.listdir(child))-{'ANDND-ask.txt','ANDND-reply.txt'}:
                raise push.DeliveryError('The DM folder must be dedicated to Ask DM.')
        finally:
            os.close(child)
    finally:
        os.close(fd)
    return folder/'DM'


def node_path():
    # Bazzite may have Node in the toolbox only. Prefer the installed desktop
    # runtime when available, then the existing user-local Node distribution.
    node = shutil.which('node') or str(Path.home()/'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node')
    if not os.access(node,os.X_OK):
        raise push.DeliveryError('A desktop Node 22 runtime is required.')
    return node


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--live',action='store_true',help='Allow individual requests after phone confirmation')
    parser.add_argument('--model',help='OpenAI model compatible with strict output and reasoning effort none')
    args = parser.parse_args()
    if args.live != bool(args.model) or (args.model and not re.fullmatch(r'[a-z0-9][a-z0-9._-]{0,95}',args.model)):
        parser.error('Use both --live and --model MODEL, or omit both for offline pairing.')
    if not sys.stdin.isatty() or not sys.stdout.isatty():
        parser.error('Open an interactive desktop terminal to view the temporary pairing code.')
    if not shutil.which(push.CLI):
        bridge = shutil.which('host-spawn') or shutil.which('distrobox-host-exec')
        if not bridge or not push.HOST_CLI.is_file() or os.environ.get('ANDND_DM_HOST')=='1':
            raise push.DeliveryError('Start in the KDE desktop terminal with KDE Connect installed.')
        os.execv(bridge,[bridge,'/usr/bin/env','ANDND_DM_HOST=1','/usr/bin/python3','-I','-B',
                          str(Path(__file__).resolve()),*sys.argv[1:]])
    node = node_path()
    folder = shared(push.PIN.read_text(encoding='ascii').strip())
    print('In Ask DM, choose the DM subfolder of the shared ANDND directory.',flush=True)
    os.execv(node,[node,str(ROOT/'campaign/dm-desktop.cjs'),'--folder',str(folder),
                   *(['--live','--model',args.model] if args.live else [])])


if __name__=='__main__':
    try:
        main()
    except (OSError,UnicodeError,push.DeliveryError):
        raise SystemExit('Could not start Ask DM. Check the paired phone, KDE Connect filesystem access to Documents/ANDND, a dedicated DM subfolder and desktop Node 22.') from None
