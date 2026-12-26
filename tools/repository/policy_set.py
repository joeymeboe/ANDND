"""Apply or retire one separately reviewed R1 instruction set. Never approve it here."""
from pathlib import Path
import argparse
import json
import os
import sys
import tempfile
sys.path.insert(0,str(Path(__file__).resolve().parent))
import guidance as g


def sync(folder):
    fd=os.open(folder,os.O_RDONLY|os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def replace(path,data):
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        f.write(data)
        os.fchmod(f.fileno(),0o644)
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name,path)
    sync(path.parent)


def change(repo,unit,root,undo=False):
    stage=unit/'staged'
    trusted=g.inspect(repo,stage)
    proof=json.loads((unit/'review.json').read_bytes())
    g.demand(proof.get('accepted') is True and proof.get('reviewer')=='gh-review'
             and proof.get('patch')==g.sha256((unit/'integration.patch').read_bytes()).hexdigest()
             and proof.get('files')==trusted['files'],'independent decision for the exact files required')
    src=(unit/'base'/g.ROOT).read_bytes()
    g.demand(g.sha256(src).hexdigest()==g.PIN,'wrong starting instructions')
    files={name:(stage/name).read_bytes() for name in trusted['files']}
    before={name:(src if name==g.ROOT else None) for name in files}
    for name,body in files.items():
        g.demand(g.sha256(body).hexdigest()==trusted['files'][name],'stage drift')
    def current(name):
        path=root/name
        g.demand(path.resolve()==path,'linked destination')
        value=path.read_bytes() if path.exists() else None
        g.demand(value in (before[name],files[name]),'preserve newer edit in '+name)
        return value
    for name in files:
        current(name)
    if not undo:
        g.demand((root/'tools/repository/README.md').is_file(),'missing repository procedure')
        g.demand(all(str(p.relative_to(root)) in files for p in (root/g.GUIDES).glob('*.md')),
                 'unmapped guide before install')
    # Install guides first. Restore the old root first. Each prefix can be resumed safely.
    sequence=list(files) if undo else list(reversed(files))
    for name in sequence:
        dest=root/name
        value=current(name)
        goal=before[name] if undo else files[name]
        if value==goal:
            continue
        if goal is None:
            os.unlink(dest)  # Only the exact postimage of a previously absent guide.
            sync(dest.parent)
        else:
            dest.parent.mkdir(parents=True,exist_ok=True)
            replace(dest,goal)
    if not undo:
        g.inspect(repo,root)
    else:
        g.demand(all(current(n)==b for n,b in before.items()),'restore incomplete')


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('action',choices=['install','restore'])
    args=cli.parse_args()
    here=Path.cwd().resolve()
    change(here,here/'private/github-maintenance/r1/1',here,args.action=='restore')
    print('Checked '+args.action+' of reviewed instruction set.')
