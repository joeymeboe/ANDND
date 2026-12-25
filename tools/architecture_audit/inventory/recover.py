"""Seal editable files only. Verification restores to a fresh disposable root."""
from protect import *
import tempfile, zlib, struct
dest=base/'recovery'
proof=base/'1.5/recovery.json'
ledger=base/'1.3/members.jsonl'
def selected():
    for m in read(entries):
        status,origin=classify(m)
        if status=='approved' and origin in ('project source','public evidence','release wrapper'):
            yield m
def seal():
    assert not dest.exists() and not proof.exists()
    dest.mkdir(mode=0o700)
    assert dest.stat().st_uid==os.getuid() and not dest.is_symlink()
    digest={r['id']:r['sha256'] for r in read(ledger) if not r['parent'] and r['status']=='approved'}
    assert shutil.disk_usage(dest).free>sum(2*m['size'] for m in selected())+1024**2
    items=[]
    with (dest/'baseline.bin').open('xb') as f:
        for m in selected():
            if m['id'] not in digest: continue
            data=content(m)
            assert sha(data)==digest[m['id']]
            payload=zlib.compress(data,3)
            items.append(dict(id=m['id'],path=m['path'],mode=stat.S_IMODE(m['mode']),sha256=sha(data),offset=f.tell(),length=len(payload)))
            f.write(payload)
        f.flush()
        os.fsync(f.fileno())
        os.fchmod(f.fileno(),0o400)
    dest.chmod(0o500)
    save(proof,dict(items=items,seal=sha((dest/'baseline.bin').read_bytes()),verified=False,
        version='0.155 code 155',prior='evidence/production/world75/journey/receipt.md',
        contract='WebView localStorage, IndexedDB House primary/mirror/prior and queued actions, shared preferences and live desktop stores excluded.'))
def verify():
    doc=json.loads(proof.read_text())
    blob=(dest/'baseline.bin').read_bytes()
    assert sha(blob)==doc['seal']
    allowed={m['id']:m for m in selected()}
    protected={'private/phone-campaigns/synthetic.save':b'{"revision":9}','private/phone-expeditions/queue/unsent':b'{"pending":true}'}
    with tempfile.TemporaryDirectory() as temp:
        for name,data in protected.items():
            file=Path(temp)/name
            file.parent.mkdir(parents=True,exist_ok=True)
            file.write_bytes(data)
        for r in doc['items']:
            m=allowed.pop(r['id'])
            assert m['path']==r['path'] and stat.S_IMODE(m['mode'])==r['mode']
            file=Path(temp)/r['path']
            assert file.is_relative_to(temp) and '..' not in file.parts
            file.parent.mkdir(parents=True,exist_ok=True)
            with file.open('xb') as f:
                f.write(zlib.decompress(blob[r['offset']:r['offset']+r['length']]))
            file.chmod(r['mode'])
            assert sha(file.read_bytes())==r['sha256'] and stat.S_IMODE(file.stat().st_mode)==r['mode']
        for name,data in protected.items(): assert (Path(temp)/name).read_bytes()==data
    doc.update(verified=True,unavailable=list(allowed),synthetic_preserved=len(protected))
    print(len(doc['items']),len(allowed),doc['seal'])
    if not json.loads(proof.read_text())['verified']: save(proof,doc)
if __name__=='__main__':
    import sys
    if sys.argv[1:]==['--seal']: seal()
    verify()
