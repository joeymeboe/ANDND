"""Check the ANDND Git destination. This module never fetches or pushes Git data."""
import argparse
import json
import os
import re
import subprocess
from pathlib import Path


OWNER = 'joeymeboe'
REPO = OWNER + '/ANDND'
ID = 1512992230
URL = 'https://github.com/' + REPO + '.git'
MAIN = 'refs/heads/main'
REFS = {'main': MAIN, 'windows': r'refs/heads/windows/[A-Za-z0-9][A-Za-z0-9_-]*',
        'tag': r'refs/tags/android-v[0-9]+\.[0-9]+'}


class Hold(ValueError):
    """A redacted refusal. Leave the local candidate and unrelated work intact."""


def check_ref(ref, purpose='main'):
    if purpose not in REFS or not isinstance(ref, str) or not re.fullmatch(REFS[purpose], ref):
        raise Hold('unexpected destination ref')


def _read(argv, env):
    try:
        result = subprocess.run(argv, env=env, stdin=subprocess.DEVNULL,
                                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                check=True, timeout=30)
        return result.stdout.decode('utf-8').removesuffix('\n').removesuffix('\r')
    except (OSError, subprocess.SubprocessError, UnicodeError):
        # Raw Git URLs, authentication errors and configuration must stay local.
        raise Hold('cannot verify ' + ('GitHub account or repository' if argv[0] == 'gh'
                                       else 'local Git settings')) from None


def _local(repo, require_origin):
    if any(os.environ.get(k) for k in ('GH_TOKEN', 'GITHUB_TOKEN')):
        raise Hold('ambient authentication override')
    # Leave the desktop session and credential store alone. Discard Git overrides,
    # including inherited helpers and traces, only for this process tree.
    env = {k: v for k, v in os.environ.items()
           if not k.startswith(('GIT_', 'GH_', 'GITHUB_')) or k == 'GH_CONFIG_DIR'}
    env.update(GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM='1',
               GIT_TERMINAL_PROMPT='0', GIT_ALLOW_PROTOCOL='https',
               GH_HOST='github.com', GH_PROMPT_DISABLED='1',
               GH_NO_UPDATE_NOTIFIER='1', GH_NO_EXTENSION_UPDATE_NOTIFIER='1')
    git = ['git', '-C', str(Path(repo).resolve())]
    for settings in (None, env):
        keys = _read(git + ['config', '--null', '--list', '--name-only'], settings)
        names = set(keys.lower().split('\0'))
        if any(k.startswith('url.') and k.endswith(('.insteadof', '.pushinsteadof'))
               for k in names):
            raise Hold('Git URL rewrite configured')
        if names.intersection({'remote.origin.pushurl', 'remote.origin.mirror',
                               'remote.origin.push', 'remote.origin.vcs'}):
            raise Hold('alternate push settings')
        if require_origin or 'remote.origin.url' in names:
            if _read(git + ['config', '--null', '--get-all', 'remote.origin.url'], settings) != URL + '\0':
                raise Hold('unexpected origin')
        if settings is env and any(k.startswith('http.') for k in names):
            raise Hold('local HTTP override')
    # gh auth status can contact the server. Read only the local account first.
    if _read(['gh', 'config', 'get', 'user', '--host', 'github.com'], env) != OWNER:
        raise Hold('wrong or unknown local account')
    return git, env


def verify(root, ref=MAIN, *, purpose='main'):
    """Fresh account and metadata check at the authoritative checkout, before transfer."""
    check_ref(ref, purpose)
    _, env = _local(root, True)
    api = ['gh', 'api', '--hostname', 'github.com']
    if _read(api + ['user', '--jq', '.login'], env) != OWNER:
        raise Hold('authenticated account mismatch')
    fields = '{id, full_name, private, visibility, default_branch, archived, disabled, clone_url, owner: .owner.login, push: .permissions.push}'
    try:
        data = json.loads(_read(api + ['repos/' + REPO, '--jq', fields], env))
    except json.JSONDecodeError:
        raise Hold('invalid repository metadata') from None
    if not isinstance(data, dict) or any(data.get(k) != v for k, v in (
        ('id', ID), ('owner', OWNER), ('full_name', REPO), ('clone_url', URL),
        ('default_branch', 'main'))):
        raise Hold('repository identity mismatch')
    if data.get('private') is not True or data.get('visibility') != 'private':
        raise Hold('private visibility unverified')
    if (data.get('push') is not True or data.get('disabled') is not False or
            data.get('archived') is not False):
        raise Hold('write permission unverified')
    return dict(owner=OWNER, repository=REPO, id=ID, url=URL, ref=ref, purpose=purpose)


def transport(repo):
    """After verify(), append one explicit Git operation, URL and verified ref to argv."""
    git, env = _local(repo, False)
    for setting in ('credential.helper=', 'credential.helper=!gh auth git-credential',
                    'credential.username=' + OWNER, 'credential.useHttpPath=true',
                    'http.followRedirects=false', 'http.sslVerify=true', 'http.extraHeader=',
                    'push.default=nothing', 'push.followTags=false', 'submodule.recurse=false'):
        git.extend(['-c', setting])
    return git, env


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', default='.')
    parser.add_argument('--ref', default=MAIN)
    parser.add_argument('--purpose', choices=REFS, default='main')
    args = parser.parse_args()
    try:
        print(json.dumps(verify(args.root, args.ref, purpose=args.purpose)))
    except Hold as exc:
        parser.exit(1, 'Transfer held · ' + str(exc) + '\n')
