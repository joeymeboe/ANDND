"""Run from physical project root. Inventory names, never open listed files."""
import os, stat, json, hashlib, subprocess, shutil, collections
from pathlib import Path
os.umask(0o077)
base=Path('private/architecture-audit')
public=Path('evidence/production/architecture-audit')
unit=Path.home()/'.config/systemd/user/andnd-zerotier.service'
def sha(data):
    return hashlib.sha256(data).hexdigest()
def save(file,obj):
    file.write_text(json.dumps(obj,indent=1,sort_keys=True)+'\n')
def row(r):
    return json.dumps(r,separators=(',',':'))+'\n'
def read(file):
    with file.open() as f:
        for line in f: yield json.loads(line)
def metadata(path,root='checkout'):
    src=path if root=='checkout' else unit
    s=os.lstat(src)
    kind=next((k for k,f in [('file',stat.S_ISREG),('dir',stat.S_ISDIR),('link',stat.S_ISLNK)] if f(s.st_mode)),'other')
    r=dict(id=sha(os.fsencode(root+':'+path)),root=root,path=path,kind=kind)
    for k in 'dev ino mode size mtime_ns ctime_ns nlink'.split():
        r[k]=getattr(s,'st_'+k)
    if kind=='link': r['target']=os.readlink(src)
    return r
def walk():
    stack=['.']
    while stack:
        folder=stack.pop()
        with os.scandir(folder) as entries:
            for ent in entries:
                p=ent.path[2:]
                m=metadata(p)
                yield m
                if m['kind']=='dir': stack.append(ent.path)
def roots():
    root=os.getcwd()
    data=dict(checkout=root,installed=str(unit),owner='ANDND',sources={},external=[],links=[],tools={})
    for path,owner,source in [
        ('campaign','authoring','campaign/andnd-zerotier.service'),('game','client','android/build.sh'),
        ('tools','generation','AGENTS.md'),('private/work-handoffs','stage and restore','tools/handoffs/README.md'),
        ('private/zerotier44','desktop readers','campaign/andnd-zerotier.service'),
        ('private/zerotier44/updates','retrieval, metadata only','android/publish.py'),
        ('private/android','build and signing wrapper','android/release.sh'),
        ('private/signing','identity, metadata only','android/build.sh'),
        ('ANDND-Play.html','bundle','android/build.sh')]:
        data['sources'][path]=dict(owner=owner,via=source)
    for m in walk():
        p=m['path']
        if m['kind']=='link':
            target=os.path.normpath(os.path.join(root,os.path.dirname(p),m['target']))
            data['links'].append(dict(path=p,target=m['target'],lexical='inside' if os.path.commonpath([target,root])==root else 'external',followed=False))
        if '/' not in p or p.endswith(('/.git','/AGENTS.md')) or (p.startswith('private/') and p.count('/')==1 and m['kind']=='dir') or (p.startswith('private/zerotier44/release') and p.count('/')==2):
            data['sources'].setdefault(p,dict(owner='checkout',via='android/build.sh' if p.endswith('.apk') else 'checkout listing'))
    data['external']=['installed unit metadata only via campaign/offline/release/unit.cjs, active process unverified','Android installed app and update receipts outside inspection','Android SDK, JDK, node, provider keyring and external link targets excluded','unregistered worktrees and hidden Git history unverified']
    data['tools']={t:shutil.which(t) for t in 'find unzip readelf aapt aapt2 jadx dexdump javap'.split()}
    data['installed_meta']=metadata(unit.name,'installed')
    save(base/'1.1/roots.json',data)
    print(len(data['sources']),collections.Counter(m['lexical'] for m in data['links']))
def entries():
    d=base/'1.2'
    f=d/'entries.jsonl'
    f.touch()
    proof=d/'proof.json'
    proof.touch()
    changes=[]
    rootsfile=base/'1.1/roots.json'
    for attempt in range(4):
        a={r['path']:r for r in walk()}
        b=subprocess.check_output(['find','-P','.','-mindepth','1','-printf','%P\\0']).split(b'\0')[:-1]
        names=set(map(os.fsdecode,b))
        assert len(names)==len(b)
        delta=set(a)^names
        for p in names & a.keys():
            try:
                if a[p]!=metadata(p): delta.add(p)
            except FileNotFoundError: delta.add(p)
        if not delta: break
        changes.append(sorted(delta))
    else: raise RuntimeError('unstable walk')
    installed=metadata(unit.name,'installed')
    assert installed==json.loads(rootsfile.read_text())['installed_meta']
    inode=collections.defaultdict(list)
    cases=collections.defaultdict(list)
    with f.open('w') as out:
        for p,r in sorted(a.items()):
            cases[p.casefold()].append(p)
            if r['kind']=='file' and r['nlink']>1: inode[str((r['dev'],r['ino']))].append(p)
            out.write(row(r))
        out.write(row(installed))
    save(proof,dict(roots=sha(rootsfile.read_bytes()),entries=sha(f.read_bytes()),find=len(b),walk=len(a),installed=1,changes=changes,
        kinds=collections.Counter(r['kind'] for r in a.values()),hardlinks=inode,
        casing=[v for v in cases.values() if len(v)>1],links_followed=0))
    print(len(a),len(inode),len(changes),collections.Counter(r['kind'] for r in a.values()))
if __name__=='__main__':
    roots()
    entries()
