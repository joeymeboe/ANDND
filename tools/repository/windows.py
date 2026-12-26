"""Windows contribution preflight and isolated Bazzite review. Never pushes."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

if __package__:
    from . import destination, outgoing
else:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import destination, outgoing


def _oid(repo, ref):
    return outgoing._git(repo, 'rev-parse', '--verify', ref+'^{commit}').decode().strip()


def _scope(repo, base, tip, paths):
    proof = outgoing.audit(repo, base, tip)
    expected = set(paths)
    outgoing.require(expected and len(paths)==len(expected), 'declare each assigned path once')
    # Include earlier edits that were reverted before the tip, and both sides of moves.
    commits = outgoing._git(repo,'rev-list','--reverse','--parents',base+'..'+tip,'--')
    prior = base
    for line in commits.decode().splitlines():
        commit, *parents = line.split()
        outgoing.require(parents==[prior], 'use a linear proposal or private patch')
        names = outgoing._git(repo,'diff-tree','--no-renames','--no-commit-id','-r','-z',
                              '--name-only',prior,commit,'--')
        outgoing.require({p.decode() for p in names.split(b'\0') if p} <= expected,
                         'unassigned path in proposal history')
        prior = commit
    outgoing.require(prior==tip and outgoing._git(repo,'diff-tree','--no-commit-id',
                     '-r','-z','--name-only',base,tip,'--'), 'empty proposal')
    return proof


def preflight(repo, base, paths, *, online=False):
    """Offline by default. Only explicit authorized online checks query GitHub."""
    repo = Path(repo).resolve(strict=True)
    branch = outgoing._git(repo,'symbolic-ref','HEAD').decode().strip()
    destination.check_ref(branch,'windows')
    outgoing.require(_oid(repo,'refs/remotes/origin/main')==base, 'unconfirmed main baseline')
    outgoing.require(not outgoing._git(repo,'status','--porcelain','--untracked-files=no'),
                     'uncommitted changes')
    tip = _oid(repo,branch)
    proof = _scope(repo,base,tip,paths)
    result = dict(audit=proof,ref=branch,tip=tip,state='offline')
    if online:
        destination.verify(repo,branch,purpose='windows')
        git,env = destination.transport(repo)
        refs = destination._read(git+['ls-remote','--refs',destination.URL,destination.MAIN,branch],env)
        current = dict(line.split('\t')[::-1] for line in refs.splitlines())
        outgoing.require(current.get(destination.MAIN)==base, 'remote main changed')
        outgoing.require(current.get(branch,tip)==tip, 'review branch already in use')
        if branch in current:
            result['state'] = 'already-present'
        else:
            result.update(state='available', refspec=tip+':'+branch)
    return result


def review(repo, base, paths, patch, expected, output):
    """Prepare a private cached diff against an accepted local HEAD. Never execute it."""
    if sys.platform!='linux':
        raise ValueError('review on the Bazzite integration host')
    sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
    from repository import candidate
    repo = Path(repo).resolve(strict=True)
    output = Path(output).resolve()
    patch = Path(patch)
    outgoing.require(_oid(repo,'HEAD')==base, 'main baseline changed')
    outgoing.require(not output.exists() and not output.is_relative_to(repo),
                     'choose an unused private review directory outside the source checkout')
    outgoing.require(patch.suffix=='.patch' and not patch.is_symlink() and patch.is_file()
                     and patch.stat().st_size < outgoing.LIMIT, 'expected a private patch')
    data = patch.read_bytes()
    outgoing.require(sha256(data).hexdigest()==expected.lower(), 'patch digest mismatch')
    candidate.start(output,repo,base)
    candidate.git(output,'apply','--cached','--whitespace=nowarn','-',data=data)
    tree = candidate.oid(output,'write-tree')
    tip = candidate.oid(output,'-c','user.name=Offline review',
                        '-c','user.email=review@example.invalid','commit-tree',
                        tree,'-p',base,'-m','Private patch inspection')
    proof = _scope(output,base,tip,paths)
    return dict(state='awaiting-review',patch=expected.lower(),audit=proof)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    commands = cli.add_subparsers(dest='action',required=True)
    for name in ('check','review'):
        cmd = commands.add_parser(name)
        cmd.add_argument('--repo',default='.')
        cmd.add_argument('--base',required=True)
        cmd.add_argument('--path',action='append',required=True)
        if name=='check':
            cmd.add_argument('--online',action='store_true')
        else:
            cmd.add_argument('--patch',required=True)
            cmd.add_argument('--sha256',required=True)
            cmd.add_argument('--output',required=True)
    args = cli.parse_args()
    try:
        if args.action=='check':
            proof = preflight(args.repo,args.base,args.path,online=args.online)
        else:
            proof = review(args.repo,args.base,args.path,args.patch,args.sha256,args.output)
    except (OSError, ValueError, subprocess.SubprocessError):
        cli.exit(1,'Contribution held. Check the trusted base, scope, clean tip and destination. '
                   'Keep all local work and any review directory.\n')
    print(json.dumps(proof, sort_keys=True))


if __name__=='__main__':
    main()
