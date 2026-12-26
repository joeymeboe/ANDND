"""Exercise 4.1 with disposable Git config and simulated gh replies. No network."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import destination as d


def run(folder):
    repo = Path(folder)
    stage = repo / 'isolated'
    for root in (repo, stage):
        subprocess.run(['git', 'init', '--quiet', str(root)], check=True)

    def config(*args):
        subprocess.run(['git', '-C', folder, 'config', *args], check=True)

    config('remote.origin.url', d.URL)
    metadata = dict(id=1512992230, owner='joeymeboe', full_name='joeymeboe/ANDND',
                    clone_url='https://github.com/joeymeboe/ANDND.git', default_branch='main',
                    private=True, visibility='private', push=True, disabled=False, archived=False)
    local = account = 'joeymeboe'
    events = []
    read = d._read

    def fake(argv, env):
        if argv[0] == 'git':
            assert argv[3] == 'config'
            return read(argv, env)
        assert argv[0] == 'gh'
        if argv[1] == 'config':
            assert argv[2:] == ['get', 'user', '--host', 'github.com']
            events.append('local')
            return local
        assert argv[1:4] == ['api', '--hostname', 'github.com']
        events.append(argv[4])
        if argv[4] == 'user':
            return account
        assert argv[4] == 'repos/joeymeboe/ANDND'
        return json.dumps(metadata)

    reject_count = 0

    def refuse(*args, expected=None, **kwargs):
        nonlocal reject_count
        events.clear()
        try:
            d.verify(repo, *args, **kwargs)
        except d.Hold as reason:
            assert 'other' not in str(reason)
            if expected is not None:
                assert events == expected, events
            reject_count += 1
        else:
            raise AssertionError('unsafe destination accepted')

    with patch.object(d, '_read', fake):
        assert d.verify(repo)['ref'] == 'refs/heads/main'
        assert events == ['local', 'user', 'repos/joeymeboe/ANDND']
        for ref, purpose in [('refs/tags/android-v0.174', 'tag'),
                             ('refs/heads/windows/desk-1', 'windows')]:
            assert d.verify(repo, ref, purpose=purpose)['ref'] == ref
            refuse(ref, expected=[])
        refuse('refs/heads/other', expected=[])
        refuse('refs/tags/android-v0.2:main', purpose='tag', expected=[])
        refuse('refs/heads/windows/../main', purpose='windows', expected=[])
        for local in ('', 'other'):
            refuse(expected=['local'])
        local = d.OWNER
        account = 'other'
        refuse(expected=['local', 'user'])
        account = d.OWNER
        for change in [dict(private=False), dict(visibility='public'), dict(push=None),
                       dict(archived=True), dict(disabled=True), dict(id=99),
                       dict(owner='other'), dict(default_branch='other')]:
            with patch.dict(metadata, change):
                refuse()
        config('--add', 'remote.origin.url', 'https://other.invalid/repo')
        refuse(expected=[])
        config('--replace-all', 'remote.origin.url', d.URL)
        for key, value in [('remote.origin.pushurl', 'https://other.invalid/repo'),
                           ('url.https://other.invalid/.pushInsteadOf', 'https://github.com/'),
                           ('url.https://other.invalid/.insteadOf', 'https://github.com/'),
                           ('http.sslVerify', 'false')]:
            config(key, value)
            refuse(expected=[])
            config('--unset', key)
        with patch.dict(os.environ, GIT_TRACE='1', GIT_SSL_NO_VERIFY='true'):
            argv, env = d.transport(stage)
        assert 'GIT_TRACE' not in env and 'GIT_SSL_NO_VERIFY' not in env
        assert env['GIT_ALLOW_PROTOCOL'] == 'https' and env['GIT_TERMINAL_PROMPT'] == '0'
        helpers = subprocess.check_output([*argv, 'config', '--get-all', 'credential.helper'],
                                          env=env, text=True)
        assert helpers.splitlines() == ['', '!gh auth git-credential']
        print(f'Main, scoped tags, Windows and isolated transport passed. {reject_count} refusals.')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as directory, patch.dict(
            os.environ, {'HOME': directory, 'PATH': os.environ['PATH'],
                         'GIT_CONFIG_NOSYSTEM': '1', 'GIT_CONFIG_GLOBAL': os.devnull},
            clear=True):
        run(directory)
