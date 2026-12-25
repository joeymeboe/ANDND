#!/usr/bin/env python3
"""Send one versioned ANDND release to the locally pinned KDE Connect peer."""
import argparse
import ctypes
import errno
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import stat
import subprocess
import sys

SCRIPT = Path(__file__).resolve()
PIN = SCRIPT.parents[1] / 'private/delivery/device'
CLI = 'kdeconnect-cli'
HOST_CLI = Path("/run/host/usr/bin/kdeconnect-cli")


class DeliveryError(Exception):
    """An unsafe or ambiguous result. Do not silently submit another copy."""


class StagingUnavailable(Exception):
    """Cannot start a staged copy. No publication attempted yet."""


def run(*argv):
    try:
        return subprocess.run(argv, check=True, capture_output=True, text=True,
                              timeout=35).stdout.strip()
    except (OSError, subprocess.SubprocessError, UnicodeError) as exc:
        # Command output and arguments can contain personal device details.
        raise DeliveryError(f'{argv[0]} did not complete successfully.') from exc


def require_peer(peer):
    available = run(CLI, '--list-available', '--id-only')
    if peer not in available.splitlines():
        raise DeliveryError('The pinned device is not paired and reachable. Check KDE Connect.')


def sftp(peer, method):
    reply = run('busctl', '--user', '--json=short', '--timeout=25s', 'call',
                'org.kde.kdeconnect', f'/modules/kdeconnect/devices/{peer}/sftp',
                'org.kde.kdeconnect.device.sftp', method)
    if not reply:
        return None
    try:
        value = json.loads(reply)['data'][0]
        return value
    except (ValueError, TypeError, KeyError, IndexError) as exc:
        raise DeliveryError('Unexpected D-Bus reply.') from exc


def target_directory(root, directories):
    # KDE versions expose path labels via a map of strings or variants.
    candidates = []
    primary = root / 'storage/emulated/0'
    primary_keys = ('/storage/emulated/0', str(primary))
    if isinstance(directories, dict):
        for key, value in directories.items():
            if isinstance(value, dict):
                value = value.get('data')
            # Modern KDE Connect gives the primary volume a translated name.
            # Accept only its exact advertised path, never search other volumes.
            if isinstance(value, str) and (key in primary_keys or value in primary_keys):
                candidates.append(primary / 'Documents' / 'ANDND')
                continue
            if value in ('ANDND', 'Documents'):
                label, path = value, key
            elif key in ('ANDND', 'Documents'):
                label, path = key, value
            else:
                continue
            if not isinstance(path, str) or not path or '\0' in path or path.startswith('//'):
                continue
            folder = Path(path)
            if '..' in folder.parts:
                continue
            if folder.is_absolute():
                folder = folder.relative_to(root if folder.is_relative_to(root) else '/')
            if not folder.parts or folder.parts[0] == 'storage':
                continue
            if label == 'ANDND':
                candidates.insert(0, root / folder)
            else:
                candidates.append(root / folder / 'ANDND')
    candidates.extend((root / 'ANDND', root / 'Documents' / 'ANDND'))
    for candidate in candidates:
        if (candidate.is_dir() and candidate.resolve() == candidate
                and candidate.stat().st_dev == root.stat().st_dev):
            return candidate
    return None


def mounted_folder(peer):
    if sftp(peer, 'isMounted') is not True:
        sftp(peer, 'mountAndWait')
        if sftp(peer, 'isMounted') is not True:
            error = sftp(peer, 'getMountError')
            if 'permissions missing' in str(error).lower():
                raise DeliveryError('Phone filesystem access is not granted.')
            raise DeliveryError('KDE Connect could not mount the phone.')
    name = sftp(peer, 'mountPoint')
    if not isinstance(name, str) or not name.startswith('/') or '\0' in name:
        raise DeliveryError('KDE Connect has no valid mount point.')
    root = Path(name).resolve(strict=True)
    device = root.stat().st_dev
    if run('findmnt', '--noheadings', '--output', 'FSTYPE', '--mountpoint', str(root)) != 'fuse.sshfs':
        raise DeliveryError('The reported directory is not an SSHFS mount.')
    try:
        directories = sftp(peer, 'getDirectories')
    except DeliveryError:
        directories = {}
    folder = target_directory(root, directories)
    if folder is None:
        raise DeliveryError('No shared folder named ANDND.')
    return root, folder, device


def open_directory(root, folder, device):
    # Pin every component. A directory could be replaced by a symlink after
    # target_directory() checked it, including one of the volume's parents.
    flags = os.O_DIRECTORY | os.O_NOFOLLOW | os.O_RDONLY
    fd = os.open(root, flags)
    try:
        for part in folder.relative_to(root).parts:
            if part == '..' or os.fstat(fd).st_dev != device:
                raise DeliveryError('Mount changed during delivery.')
            child = os.open(part, flags, dir_fd=fd)
            os.close(fd)
            fd = child
        if os.fstat(fd).st_dev != device:
            raise DeliveryError('Mount changed during delivery.')
        return fd
    except BaseException:
        os.close(fd)
        raise


def digest(file):
    sha = hashlib.sha256()
    for chunk in iter(lambda: file.read(1024 * 1024), b''):
        sha.update(chunk)
    return sha.hexdigest()


def remote_digest(directory, name):
    try:
        info = os.stat(name, dir_fd=directory, follow_symlinks=False)
    except FileNotFoundError:
        return None
    if not stat.S_ISREG(info.st_mode):
        raise DeliveryError('The destination is not a regular file. Nothing was replaced.')
    with os.fdopen(os.open(name, os.O_RDONLY | os.O_NOFOLLOW, dir_fd=directory), 'rb') as stream:
        return digest(stream)




def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    parser.add_argument('--dry-run', action='store_true', help='Check local files only. No device access.')
    args = parser.parse_args(argv)
    if not args.dry_run:
        raise SystemExit('Historical delivery retired.')
    apk = args.apk.absolute()
    if not re.fullmatch(r'ANDND-[0-9]+(?:\.[0-9]+)*\.apk', apk.name):
        parser.error('Expected an ANDND-<version>.apk filename.')
    try:
        peer = PIN.read_text(encoding='ascii').strip()
    except (OSError, UnicodeError):
        parser.error('Set the paired device ID in private/delivery/device.')
    if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}', peer):
        parser.error('Expected exactly one KDE Connect device ID in private/delivery/device.')
    if apk.is_symlink() or not apk.is_file() or not apk.stat().st_size:
        parser.error('Expected a nonempty regular APK file, not a symlink.')
    try:
        with apk.open('rb') as source:
            expected = digest(source)
        if args.dry_run:
            print(f'DRY RUN {apk.name} SHA-256 {expected}. Device not contacted.')
        return 0
    except DeliveryError as exc:
        print(f'FAILED {exc}', file=sys.stderr)
    except OSError as exc:
        print(f'FAILED File operation interrupted ({exc.strerror}). Check the phone before retrying.', file=sys.stderr)
    return 1


if __name__ == '__main__':
    sys.exit(main())
