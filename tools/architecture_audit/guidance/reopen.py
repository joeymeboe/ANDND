"""Versioned proposal only. Reopen one roadmap item without changing production IDs."""
from proposals import *
import zlib
def build():
    old=out41/'guidance.jsonl';new=out41/'guidance-v2.jsonl'
    plan=list(p.read(old));assert len(plan)==40
    saved=(base/'recovery/baseline.bin').read_bytes()
    proof=json.loads((out41/'guidance-proof.json').read_text())
    assert digest(saved)==proof['recovery'] and pin(old)==proof['sha256']
    patch=[];count=0
    with new.open('w') as dest:
        for r in plan:
            path=r['path'];m,data=current(path);b=r['backup']
            assert zlib.decompress(saved[b['offset']:b['offset']+b['length']])==data
            assert digest(data)==r['before'] and m['id']==r['id'] and m['nlink']==1 and m['ino']==r['ino']
            def replay():
                out=data
                for e in reversed(r['ranges']):
                    assert digest(data[e['start']:e['end']])==e['sha256']
                    out=out[:e['start']]+e['replacement'].encode()+out[e['end']:]
                return out
            after=replay()
            assert digest(after)==r['after']
            s=data.splitlines(keepends=True)
            def add(n,new):
                pos=sum(map(len,s[:n-1]))
                r['ranges'].append(dict(line=n,endLine=n,start=pos,end=pos+len(s[n-1]),replacement=new,sha256=digest(s[n-1]),unit='byte',operation='replace'))
            if path=='ROADMAP.md':
                e=r['ranges'][0]
                assert e['line']==337 and e['replacement'].startswith('- [x] **11 ·')
                e['replacement']=e['replacement'].replace('- [x]','- [ ]',1)
            if path=='TODO.md':
                e=r['ranges'][0]
                assert e['line']==213 and '**100%**' in e['replacement']
                e['replacement']=e['replacement'].replace('**100%** · 13/13','**Reopened for travel and capability review** · Prior limited checks 13/13')
                assert sum(l.startswith(b'- [ ]') for l in s[12:221])==33
                add(5,s[4].decode().replace('33 open priority items','34 open priority items'))
                add(212,s[211].decode().replace('[x]','[ ]',1))
                add(290,s[289].decode().replace('Complete in 0.155 for the approved one-way journey into the Village.','Open for lawful exit, return and capability parity. The 0.155 evidence covered one-way travel.'))
            r['ranges'].sort(key=lambda x:x['start'])
            after=replay();r['after']=digest(after)
            if path=='TODO.md':assert sum(l.startswith(b'- [ ]') for l in after.splitlines()[12:221])==34
            count+=len(r['ranges']);rows(dest,r)
            patch.extend(difflib.unified_diff(data.decode().splitlines(True),after.decode().splitlines(True),fromfile='a/'+path,tofile='b/'+path))
    with tempfile.TemporaryDirectory() as tmp:
        for r in plan:
            target=Path(tmp)/r['path'];target.parent.mkdir(exist_ok=True,parents=True)
            target.write_bytes(current(r['path'])[1])
        patch=''.join(patch)
        subprocess.run(['patch','--batch','-F0','-p1'],input=patch.encode(),cwd=tmp,capture_output=True,check=True)
        assert all(pin(Path(tmp)/r['path'])==r['after'] for r in plan)
    (out41/'guidance-v2.patch').write_text(patch)
    assert not {r['path'] for r in p.read(out41/'gameplay-v2.jsonl')} & {r['path']for r in plan}
    proof.update(prior=pin(old),sha256=pin(new),ranges=count,patch=digest(patch.encode()),changed=['TODO.md:5,212,213,290','ROADMAP.md:337'],statusGate='Reconcile imported roadmap/11 after review. tools/handoffs/catalog.py:177–192 blocks pending scope when reopened. Keep production/11 and 32 schedules unchanged. Historical final transfer evidence still pertains only to its original scope.')
    (out41/'guidance-v2-proof.json').write_text(json.dumps(proof,indent=1))
    print(proof['sha256'],count)
if __name__=='__main__':build()
