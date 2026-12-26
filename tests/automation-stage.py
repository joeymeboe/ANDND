"""Offline CLI regression. Only the disposable checkout contains synthetic edits."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile

TOOL = Path(__file__).resolve().parents[1] / 'tools/automation_checks/stage.py'


def write(folder, name, value):
    path = folder / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(value)


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    task = 'private/proposal'
    unit = root / task
    old, new, frozen = 'game/menu.js', 'tests/menu.cjs', 'campaign/session-desktop40.cjs'
    spec = ['--file', old, '--new', new, '--freeze', frozen]
    secret = b'Bearer ' + b'Q' * 25

    def run(expected, *args):
        result = subprocess.run([sys.executable, '-B', TOOL, *args], cwd=root, capture_output=True)
        assert secret not in result.stdout + result.stderr
        assert result.returncode == expected and not result.stderr, (args, result)
        return json.loads(result.stdout)

    for folder in [root, unit / 'base', unit / 'staged']:
        write(folder, old, b'previous\n')
        write(folder, frozen, b'frozen\n')
    write(unit / 'staged', old, b'changed')  # Missing final LF must round-trip exactly.
    run(1, 'pack', task, *spec)  # No new postimage.
    write(unit / 'staged', new, b'menu check\n')
    run(1, 'pack', task, '--file', old, new)  # No original, must declare --new.
    run(1, 'pack', task, '--file', old, '--freeze', old)
    for bad in ['../game/menu.js', 'private/name.js', '/test.js', 'game/credentials.json']:
        run(1, 'pack', task, '--new', bad)
    link = unit / 'staged' / 'game/link.js'
    link.symlink_to(root / old)
    run(1, 'pack', task, '--new', 'game/link.js')
    (unit / 'staged' / 'tools').symlink_to(root / 'game', target_is_directory=True)
    run(1, 'pack', task, '--new', 'tools/menu.js')
    write(unit / 'staged', new, secret)
    assert 'sensitive' in run(1, 'pack', task, *spec)['reason']
    write(unit / 'staged', new, b'menu check\n')
    write(root, old, b'drift\n')
    assert run(1, 'pack', task, *spec)['drift'] == [old]
    assert not (unit / 'integration.patch').exists()
    write(root, old, b'previous\n')
    packed = run(0, 'pack', task, *spec)
    assert run(0, 'check', task, *spec) == packed
    assert (root / old).read_bytes() == b'previous\n' and not (root / new).exists()
    patch = unit / 'integration.patch'
    hashes = json.loads((unit / 'hashes.json').read_bytes())
    assert hashes['files'][new]['before'] is None
    assert hashes['files'][old]['after'] == hashlib.sha256(b'changed').hexdigest()
    assert packed['patch'] == hashes['patch'] == hashlib.sha256(patch.read_bytes()).hexdigest()
    assert 'Existing' in run(1, 'pack', task, *spec)['reason']
    write(root, old, b'changed')
    assert run(1, 'check', task, *spec)['already'] == [old]
    write(root, old, b'previous\n')
    write(root, frozen, b'other\n')
    assert run(1, 'check', task, *spec)['drift'] == [frozen]
    write(root, frozen, b'frozen\n')

    peer = 'private/peer'
    paths = [old, frozen, 'campaign/offline/runtime/reader53.json', 'tools/release/policy.py',
             'campaign/import.cjs']
    for name in paths:
        if not (root / name).exists():
            write(root, name, b'original\n')
        write(root / peer / 'base', name, (root / name).read_bytes())
        write(root / peer / 'staged', name, b'peer\n')
    write(root / peer / 'staged', 'campaign/new.cjs', b'peer\n')
    write(root / peer / 'staged', 'campaign/import.cjs', b"require('./new.cjs')\n")
    report = run(3, 'pack', peer, '--file', *paths, '--new', 'campaign/new.cjs')
    assert set(report['review']) == {*paths[1:], 'campaign/new.cjs'}
    assert run(1, 'check', task, *spec, '--against', peer)['overlaps'] == sorted([old, frozen])
    patch.write_bytes(patch.read_bytes() + b'altered\n')
    assert 'digest' in run(1, 'check', task, *spec)['reason']
    print('PASS exact reconstruction, drift, new/missing, overlap, protected paths, leaks, links and tampering')
