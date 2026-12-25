"""Seal reviewed duplicate deployment modules only. No action on deployments."""
from execute import *
def assemble_extras(ledger):
    meta=catalog()
    sources={r['path']:r for r in read(D/'gameplay-v4.jsonl')}
    known={r['id'] for r in jsonfile(D/'copies.json')['records']}
    packed=bytearray();refs={};items=[]
    for target in ledger:
        for r in jsonfile(target):
            m=meta[r['id']];p=m['path'];src=sources[r['source']]
            demand(r['id'] not in known and not r['approval'],'alias conflict')
            known.add(r['id'])
            demand(p==r['path'] and eligible_copy(p) and p.split('/',3)[-1]==src['path'] and src['path'].startswith(('game/','campaign/')) and src['path'].endswith(('.js','.cjs')),'source relation')
            demand(m['dev']==r['dev'] and m['ino']==r['ino'] and stat.S_IMODE(m['mode'])==r['mode'],'changed entry')
            data=inventory.content(m,audit_policy)
            h=sha(data);demand(h==r['before'] and r['proof'],'identity proof')
            if r['match']=='exact':
                demand(h==src['before'] and r['proof']==src['ranges'],'exact pin')
                for span in r['proof']:demand(sha(data[span['start']:span['end']])==span['sha256'],'span changed')
            else:
                lines=data.decode().splitlines()
                for proof in r['proof']:
                    text=lines[proof['line']-1]
                    check=proof['match']
                    if check=='field client compiler or caller':check={'game/build.cjs':'content-packs/play','game/session-ui.js':'ContentPackPlay'}[r['source']]
                    demand(check in text and sha(text.encode())==proof['sha256'],'line pin')
            if h not in refs:
                z=zlib.compress(data,5);refs[h]=[len(packed),len(z)];packed.extend(z)
            items.append(dict(id=m['id'],path=p,before=h,mode=r['mode'],kind='inactive-module',eligible=True,approval=False,
                recovery=refs[h],proof=[dict(source=src['path'],match=r['match'],sourcePin=src['before'],proofPin=sha(row(r['proof']).encode()),index=len(items))]))
    return packed,items
def seal(name,ref,directory):
    sources=[base/'3.5/v4'/ref]
    packed,items=assemble_extras(sources)
    folder=base/directory
    if not folder.exists():
        folder.mkdir(mode=0o700)
        with (folder/'copies.bin').open('xb') as f:
            f.write(packed);f.flush();os.fsync(f.fileno());os.fchmod(f.fileno(),0o400)
        folder.chmod(0o500)
    raw=get(folder/'copies.bin')
    demand(raw==packed,'copy buffer drift')
    with tempfile.TemporaryDirectory() as temp:
        for item in items:
            i,n=item['recovery']
            path=Path(temp)/item['id']
            with path.open('xb') as f:f.write(zlib.decompress(raw[i:i+n]))
            path.chmod(item['mode'])
            demand(sha(get(path))==item['before'] and stat.S_IMODE(path.stat().st_mode)==item['mode'],'restore drift')
    save(D/name,dict(seal=sha(raw),sealedPath=directory+'/copies.bin',verified=True,records=items,inputs={str(p):checksum(p) for p in sources}))
    print(len(items),sha(raw))
if __name__=='__main__':
    seal('extra-copies.json','retirement.json','recovery-extra')
    seal('launcher-copies.json','extra.json','recovery-launchers')
