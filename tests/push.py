#!/usr/bin/env python3
"""Exercise the ANDND sender entirely in temporary directories with fake subprocesses."""
import contextlib
import errno
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.dont_write_bytecode = True
script = Path(__file__).resolve().parents[1] / 'android/push.py'
spec = importlib.util.spec_from_file_location('delivery', script)
push = importlib.util.module_from_spec(spec)
spec.loader.exec_module(push)


class DeliveryTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.phone = self.root / 'mounted phone'
        self.phone.mkdir()
        self.target = self.phone / 'ANDND'
        self.apk = self.root / 'ANDND-0.2.apk'
        self.apk.write_bytes(b'mocked-release-bytes')
        self.hash = hashlib.sha256(self.apk.read_bytes()).hexdigest()
        self.pin = self.root / 'device'
        self.peer = 'mock_phone'
        self.pin.write_text(self.peer + '\n')
        self.available = 'unrelated\n' + self.peer + '\n'
        self.mounted = False
        self.granted = True
        self.fstype = 'fuse.sshfs'
        self.labels = {}
        self.share_error = False
        self.shares = []
        self.methods = []
        self.cli = self.enterContext(patch.object(push.subprocess, 'run', side_effect=self.fake))
        self.enterContext(patch.object(push.shutil, 'which', side_effect=lambda cmd: cmd))
        self.enterContext(patch.object(push, 'PIN', self.pin))

    def fake(self, args, **kwargs):
        if args == (push.CLI, '--list-available', '--id-only'):
            output = self.available
        elif args[0] == 'busctl':
            self.assertIn('/modules/kdeconnect/devices/' + self.peer + '/sftp', args)
            method = args[-1]
            self.methods.append(method)
            if method == 'mountAndWait':
                self.mounted = self.granted
            value = {
                'isMounted': self.mounted, 'mountAndWait': self.mounted,
                'mountPoint': str(self.phone), 'getDirectories': self.labels,
                'getMountError': 'Permissions missing: filesystem access'
            }[method]
            output = json.dumps({'data': [value]})
        elif args[0] == 'findmnt':
            self.assertEqual(args[-2:], ('--mountpoint', str(self.phone)))
            output = self.fstype
        elif args[0] == push.CLI and '--share' in args:
            self.assertEqual(args,(push.CLI,'--device',self.peer,'--share',str(self.apk)))
            self.shares.append(args[-1])
            if self.share_error:
                raise subprocess.CalledProcessError(1, args)
            output = ''
        else:
            self.fail('Unexpected command ' + str(args))
        return subprocess.CompletedProcess(args, 0, stdout=output)

    def invoke(self, expected, *args):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            try:
                result = push.main([str(self.apk), *args])
            except SystemExit as exc:
                result = exc.code
        self.assertEqual(result, expected, err.getvalue())
        self.assertNotIn(self.peer, out.getvalue()+err.getvalue())
        return out.getvalue(), err.getvalue()

    def test_offline_dry_run(self):
        out, _ = self.invoke(0, '--dry-run')
        self.assertIn('DRY RUN', out)
        self.assertIn(self.hash, out)
        self.cli.assert_not_called()

    def test_rejects_invalid_inputs_before_contact(self):
        correct = self.apk
        for name in ['ANDND.apk','ANDND-1.2.zip','other-0.2.apk','ANDND-.apk','ANDND-1..2.apk','ANDND-snapshot.apk']:
            self.apk = self.root / name
            self.apk.write_bytes(b'x')
            self.invoke(2)
        self.apk = self.root / 'ANDND-1.0.apk'
        self.apk.symlink_to(correct)
        self.invoke(2)
        self.apk = correct
        self.pin.write_text('one\ntwo')
        self.invoke(2)
        self.pin.unlink()
        self.invoke(2)
        self.cli.assert_not_called()

    def test_ignores_other_devices(self):
        self.available = 'mock_phone_2\nother_device'
        self.invoke(1)
        self.assertEqual(self.methods, [])
        self.assertEqual(self.shares, [])

    def test_staged_copy_and_idempotent_repeat(self):
        self.target.mkdir()
        real_publish = push.publish
        def inspect(fd, staged, name):
            self.assertRegex(staged, r'^\.ANDND-0\.2\.apk\.[a-f0-9]+\.partial$')
            self.assertFalse((self.target/name).exists())
            self.assertEqual((self.target/staged).read_bytes(), self.apk.read_bytes())
            real_publish(fd, staged, name)
        with patch.object(push, 'publish', side_effect=inspect) as publish:
            self.assertIn('VERIFIED', self.invoke(0)[0])
            self.assertIn('already present', self.invoke(0)[0])
            publish.assert_called_once()
        self.assertEqual(self.methods.count('mountAndWait'),1)
        self.assertEqual(list(self.target.iterdir()),[self.target/self.apk.name])
        self.assertFalse(self.shares)

    def test_named_folder_and_documents_mapping(self):
        shared = self.phone/'virtual folder'
        shared.mkdir()
        self.labels = {str(shared): {'type':'s','data':'ANDND'}}
        self.assertIn('VERIFIED', self.invoke(0)[0])
        self.assertTrue((shared/self.apk.name).is_file())
        self.labels = {'Documents':'/virtual folder'}
        (shared/'ANDND').mkdir()
        self.assertIn('VERIFIED', self.invoke(0)[0])
        self.assertTrue((shared/'ANDND'/self.apk.name).is_file())
        self.assertFalse(self.shares)

    def test_only_exact_advertised_primary_volume(self):
        primary = self.phone / 'storage/emulated/0'
        inbox = primary / 'Documents/ANDND'
        inbox.mkdir(parents=True)
        for labels in [{str(primary): {'type': 's', 'data': 'Téléphone'}},
                       {'/storage/emulated/0': 'Phone storage'},
                       {'Internal storage': str(primary)}]:
            self.labels = labels
            self.assertIn('VERIFIED', self.invoke(0)[0])
            self.assertEqual((inbox / self.apk.name).read_bytes(), self.apk.read_bytes())
        self.assertFalse(self.shares)
        alternate = self.phone / 'storage/emulated/10/ANDND'
        alternate.mkdir(parents=True)
        for labels in [{}, {'/storage/emulated/10': 'Documents'},
                       {'/storage/emulated/0/..': 'ANDND'}, {'/': 'ANDND'},
                       {'//storage/emulated/0': 'ANDND'}, {str(self.phone): 'ANDND'}]:
            self.assertIsNone(push.target_directory(self.phone, labels))

    def test_directory_replaced_by_symlink_during_open(self):
        volume = self.phone / 'storage/emulated/0'
        outside = self.root / 'outside'
        (volume / 'Documents/ANDND').mkdir(parents=True)
        self.labels = {str(volume): 'Phone'}
        real_open = push.open_directory
        def swap(root, folder, device):
            volume.rename(outside)
            volume.symlink_to(outside, target_is_directory=True)
            return real_open(root, folder, device)
        with patch.object(push, 'open_directory', side_effect=swap):
            self.assertIn('SUBMITTED', self.invoke(0)[0])
        self.assertFalse(list((outside / 'Documents/ANDND').iterdir()))
        self.assertEqual(self.shares, [str(self.apk)])

    def test_existing_documents_child_only(self):
        parent = self.phone/'Documents'
        parent.mkdir()
        self.assertIn('SUBMITTED', self.invoke(0)[0])
        self.assertEqual(list(parent.iterdir()),[])
        (parent/'ANDND').mkdir()
        self.assertIn('VERIFIED', self.invoke(0)[0])
        self.assertTrue((parent/'ANDND'/self.apk.name).is_file())
        self.assertEqual(len(self.shares),1)

    def test_unauthorized_mount_uses_ordinary_sharing(self):
        self.granted = False
        out, err = self.invoke(0)
        self.assertIn('SUBMITTED',out)
        self.assertNotIn('VERIFIED',out)
        self.assertIn('not granted',err)
        for text in ['Documents/ANDND','Share and receive','Downloads','Local updates']:
            self.assertIn(text,out)
        self.assertEqual(self.shares,[str(self.apk)])
        self.share_error = True
        self.assertNotIn('SUBMITTED',self.invoke(1)[0])

    def test_rejects_stale_mount_and_symlink_escape(self):
        self.target.mkdir()
        self.fstype='ext4'
        self.assertIn('SUBMITTED',self.invoke(0)[0])
        self.assertFalse(list(self.target.iterdir()))
        self.fstype='fuse.sshfs'
        self.target.rmdir()
        outside=self.root/'outside'
        outside.mkdir()
        self.target.symlink_to(outside,target_is_directory=True)
        self.labels={'../outside':'ANDND'}
        self.assertIn('SUBMITTED',self.invoke(0)[0])
        self.assertFalse(list(outside.iterdir()))

    def test_conflict_keeps_original(self):
        self.target.mkdir()
        other=self.target/self.apk.name
        other.write_bytes(b'keep')
        self.invoke(1)
        self.assertEqual(other.read_bytes(), b'keep')
        self.assertFalse(self.shares)

    def test_concurrent_copy_does_not_clobber(self):
        self.target.mkdir()
        other=self.target/self.apk.name
        real_publish=push.publish
        def race(*args):
            other.write_bytes(b'newcomer')
            real_publish(*args)
        with patch.object(push,'publish',side_effect=race):
            self.invoke(1)
        self.assertEqual(list(self.target.iterdir()),[other])
        self.assertEqual(other.read_bytes(),b'newcomer')
        self.assertFalse(self.shares)

    def test_corrupt_upload_removed_before_publish(self):
        self.target.mkdir()
        with patch.object(push.shutil, 'copyfileobj', side_effect=lambda src,dst:dst.write(b'truncated')):
            self.invoke(1)
        self.assertFalse(list(self.target.iterdir()))
        self.assertFalse(self.shares)

    def test_unverified_final_copy_never_resubmitted(self):
        self.target.mkdir()
        with patch.object(push,'remote_digest',side_effect=[None,self.hash,None]):
            out,_=self.invoke(1)
        self.assertNotIn('VERIFIED',out)
        self.assertFalse(self.shares)

    def test_unsupported_exclusive_rename_stays_in_inbox(self):
        self.target.mkdir()
        final = self.target / self.apk.name
        for code in (errno.EOPNOTSUPP, errno.ENOSYS, errno.EINVAL):
            with self.subTest(code=code), patch.object(push,'publish',side_effect=OSError(code,'unsupported')):
                out, _ = self.invoke(0)
                self.assertIn('VERIFIED',out)
                self.assertIn(self.hash,out)
                self.assertEqual(list(self.target.iterdir()),[final])
                self.assertEqual(final.read_bytes(), self.apk.read_bytes())
                self.assertIn('already present',self.invoke(0)[0])
                final.unlink()
        self.assertFalse(self.shares)

    def test_direct_copy_race_handles_both_existing_hashes_and_symlinks(self):
        self.target.mkdir()
        final = self.target / self.apk.name
        outside = self.root / 'other'
        outside.write_bytes(b'untouched')
        for content in [b'other release', self.apk.read_bytes(), None]:
            def collide(*_):
                if content is None:
                    final.symlink_to(outside)
                else:
                    final.write_bytes(content)
                raise OSError(errno.EOPNOTSUPP,'unsupported')
            with patch.object(push, 'publish', side_effect=collide):
                if content == self.apk.read_bytes():
                    self.assertIn('already present',self.invoke(0)[0])
                else:
                    self.invoke(1)
                self.assertEqual(list(self.target.iterdir()), [final])
                self.assertEqual(final.read_bytes(), content if content is not None else b'untouched')
                self.assertEqual(final.is_symlink(), content is None)
                final.unlink()
        self.assertFalse(self.shares)

    def test_direct_write_interrupted_or_corrupt_never_retries(self):
        self.target.mkdir()
        final = self.target / self.apk.name
        real_copy = push.shutil.copyfileobj
        for error in [None,errno.EACCES]:
            def write(src, dst):
                if final.exists():
                    dst.write(b'incomplete')
                    if error:
                        raise OSError(error, 'interrupted')
                else:
                    real_copy(src, dst)
            with patch.object(push,'publish',side_effect=OSError(errno.ENOSYS,'unsupported')), \
                 patch.object(push.shutil,'copyfileobj',side_effect=write):
                out,_=self.invoke(1)
                self.assertNotIn('VERIFIED',out)
                self.assertEqual(list(self.target.iterdir()),[final])
                self.assertEqual(final.read_bytes(),b'incomplete')
                final.unlink()
        self.assertFalse(self.shares)

    def test_rename_permission_error_does_not_trigger_direct_copy_or_share(self):
        self.target.mkdir()
        with patch.object(push, 'publish', side_effect=PermissionError(errno.EACCES,'denied')):
            self.invoke(1)
        self.assertFalse(list(self.target.iterdir()))
        self.assertFalse(self.shares)

    def test_direct_copy_verified_but_staging_cleanup_fails_never_resubmits(self):
        self.target.mkdir()
        with patch.object(push,'publish',side_effect=OSError(errno.EOPNOTSUPP,'unsupported')), \
             patch.object(push.os,'unlink',side_effect=PermissionError(errno.EPERM,'denied')):
            self.invoke(1)
        self.assertEqual((self.target / self.apk.name).read_bytes(),self.apk.read_bytes())
        self.assertFalse(self.shares)

    def test_staging_read_only_uses_one_ordinary_share(self):
        self.target.mkdir()
        real_open = push.os.open
        def read_only(path,*args,**kwargs):
            if str(path).endswith('.partial'):
                raise OSError(errno.EROFS,'read-only')
            return real_open(path,*args,**kwargs)
        with patch.object(push.os,'open',side_effect=read_only):
            self.assertIn('SUBMITTED', self.invoke(0)[0])
        self.assertEqual(self.shares,[str(self.apk)])
        self.assertFalse(list(self.target.iterdir()))

    def test_container_relaunches_only_the_sender(self):
        with patch.object(push.shutil,'which',side_effect=lambda cmd:cmd if cmd=='host-spawn' else None), \
             patch.object(push,'HOST_CLI',self.apk):
            self.cli.side_effect = None
            self.cli.return_value.returncode = 0
            self.invoke(0)
            self.cli.assert_called_once_with(['host-spawn','-no-pty','/usr/bin/python3','-I','-B',
                                              str(script),str(self.apk)])


if __name__ == '__main__':
    unittest.main()
