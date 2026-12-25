"""Prepare only. No edit or restore to any existing project file."""
from decode import *
import zlib
d=base/'4.1'
source=base/'2.4/authority.json'
decisions=json.loads(source.read_text())['review']
reject={x['path'] for x in decisions if x['action']=='whole candidate' and x['path'] in {
    'game/content-packs/play.js','campaign/content-packs/play-session.cjs','campaign/content-packs/play-map.cjs','tools/campaign64/play.js'}}
assert len(reject)==4
primary={r['path']:retrieve(key) for key,r in rows.items() if not r['parent'] and r['path'] in reject}
assert set(primary)==reject
seal=base/'recovery-copies'
def match(path):
    if path.startswith('private/zerotier44/updates/'):return 'held-feed'
    if re.match(r'private/zerotier44/release(?:153a|146a)/',path):return 'held-service-rollback'
    if path in ('ANDND-Play.html','ANDND-0.155.apk'):return 'held-current'
    if re.match(r'private/zerotier44/release\d+[a-z]?/',path):return 'desktop'
    if re.fullmatch(r'ANDND-0\.\d+\.apk',path):return 'historical-apk'
    if re.match(r'private/android/build\.\w+/',path):return 'intermediate'
    if path.startswith('private/work-handoffs/attempts/'):return 'held-handoff'
    return None
def collect():
    lookup={sha(v):k for k,v in primary.items()}
    html={}
    groups={}
    for key,r in rows.items():
        if r['parent'] and r['origin']!='zip':continue
        if r.get('format') not in ('js','cjs','html'):continue
        parent=rows[r['parent']] if r['parent'] else r
        origin=match(parent['path'])
        if not origin:continue
        digest=r['sha256']
        if digest in lookup: findings={lookup[digest]:0}
        elif r.get('format')=='html':
            if digest not in html:
                data=retrieve(key)
                html[digest]={name:data.index(v) for name,v in primary.items() if v in data}
            findings=html[digest]
        else:continue
        if not findings:continue
        x=groups.setdefault(parent['id'],dict(id=parent['id'],path=parent['path'],before=parent['sha256'],kind=origin,
            eligible=not origin.startswith('held-'),decision='pending independent review',proof=[]))
        for name,offset in findings.items():
            x['proof'].append(dict(source=name,sha256=sha(primary[name]),member=key,offset=offset,length=len(primary[name])))
    print(collections.Counter(x['kind'] for x in groups.values()))
    return groups
def work():
    records=collect()
    assert not seal.exists()
    seal.mkdir(mode=0o700)
    refs={}
    with (seal/'copies.bin').open('xb') as f:
        for key,x in records.items():
            if not x['eligible']:continue
            m=inputs[key]
            x['mode']=stat.S_IMODE(m['mode'])
            data=content(m,final_policy)
            h=sha(data)
            assert h==x['before']
            if h not in refs:
                packed=zlib.compress(data,1)
                refs[h]=[f.tell(),len(packed)]
                f.write(packed)
            x['recovery']=refs[h]
            x['proposal']='retire generated copy as a whole' if x['kind']!='desktop' or x['path'].endswith('.html') else 'retire exact duplicate source'
        f.flush()
        os.fsync(f.fileno())
        os.fchmod(f.fileno(),0o400)
    seal.chmod(0o500)
    save(d/'copies.json',dict(input=sha(source.read_bytes()),seal=sha((seal/'copies.bin').read_bytes()),records=list(records.values()),verified=False))
def verify():
    file=d/'copies.json'
    plan=json.loads(file.read_text())
    blob=(seal/'copies.bin').read_bytes()
    assert sha(blob)==plan['seal']
    count=0
    with tempfile.TemporaryDirectory() as tmp:
        for x in plan['records']:
            if not x['eligible']:continue
            assert inputs[x['id']]['path']==x['path']
            at,length=x['recovery']
            fileout=Path(tmp)/x['id']
            with fileout.open('xb') as f: f.write(zlib.decompress(blob[at:at+length]))
            fileout.chmod(x['mode'])
            assert sha(fileout.read_bytes())==x['before'] and stat.S_IMODE(fileout.stat().st_mode)==x['mode']
            count+=1
    plan.update(verified=True,verifiedFiles=count)
    save(file,plan)
    print('verified',count)
if __name__=='__main__':
    import sys
    if sys.argv[1:]==['--prepare']:work()
    verify()
