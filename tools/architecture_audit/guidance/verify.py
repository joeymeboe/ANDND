"""Replay exact candidate from sealed public inputs. No edits to checkout sources."""
from proposals import *
import zlib
def verify():
    doc=json.loads((out41/'guidance.json').read_text())
    rec=json.loads((base/'1.5/recovery.json').read_text())
    sealed=(base/'recovery/baseline.bin').read_bytes()
    assert digest(sealed)==doc['recoverySeal']==rec['seal'] and rec['verified']
    patch=(out41/'guidance.patch').read_bytes()
    assert digest(patch)==doc['patchSha256']
    blocked={r['path'] for r in p.read(out41/'gameplay.jsonl')}
    blocked.update(r['path'] for r in json.loads((out41/'copies.json').read_text())['records'])
    aliases=collections.defaultdict(set)
    for prefix in ('','delta-','builds-','more-'):
        for r in p.read(out/(prefix+'paths.jsonl')):aliases[r['sha256']].add(r['id'])
    callers=collections.defaultdict(set)
    for r in p.read(base/'2.3/imports.jsonl'):
        for t in r['candidates']:callers[t].add(r['path'])
    claims={r['id']:r for r in p.read(out35/'guidance-proposals.jsonl')}
    held={'android/release.sh':['tests/quest-bundle.cjs','exit 1'],'android/build.sh':['apksigner','movement-ownership.cjs','--dry-run','exit 1'],'android/publish.py':['def status','latest()','--dry-run','raise SystemExit','audit['],'campaign/offline/release/unit.cjs':['Check unit ownership','Unexpected service changes','Check desktop release and shared root'],'tests/world75-house.cjs':['partial.get(213)','defeat.cp','[183,201]'],'tests/world75-journey.cjs':['level-ups to continue','if(verb===','session-growth-confirm'],'tests/world73-party.cjs':['ray-of-frost:foe','fireball:foe','missile:foe'],'tests/world73-pugilist.cjs':['pug-retry:foe','pug-salute:foe'],'tests/overnight-packs-field.cjs':['rebind','Download set','hash(),frozen'],'game/BUILD.md':['Never read a private slot','andnd.bell.v1.0']}
    absent={'android/publish.py':["atomic(FEED/"],'android/release.sh':['--publish &&','android/push.py','release45'],'android/push.py':['--share','def deliver('],'draft/rebuild02/android/push.py':['--share','def deliver('],'campaign/offline/release/unit.cjs':['fs.renameSync','fs.writeFileSync'],'tests/world73-party.cjs':["unavailable(spell.s.actors[0]).includes('Shield')"],'tests/world73-pugilist.cjs':['P.unavailable(roster(club)'],'tests/client64.cjs':["require('../tools/campaign64/serve.cjs')"]}
    with tempfile.TemporaryDirectory() as temp:
        orig={}; paths=set()
        for r in doc['proposed']:
            path=r['path'];meta,data=current(path)
            assert path not in paths|blocked and path!='AGENTS.md' and meta['nlink']==1
            assert (meta['dev'],meta['ino'],meta['id'])==(r['dev'],r['ino'],r['id'])
            b=r['backup'];restored=zlib.decompress(sealed[b['offset']:b['offset']+b['length']])
            assert data==restored and digest(data)==r['before']==b['sha256']
            dest=Path(temp)/path;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(restored)
            orig[path]=data;paths.add(path)
        subprocess.run(['patch','--batch','-F0','-p1'],input=patch,cwd=temp,capture_output=True,check=True)
        total=0
        with (out41/'guidance.jsonl').open('w') as dest:
            for r in doc['proposed']:
                path=r['path'];data=orig[path];after=(Path(temp)/path).read_bytes()
                assert digest(after)==r['after']
                for literal in held.get(path,[]):assert literal.encode() in after,(path,literal)
                for literal in absent.get(path,[]):assert literal.encode() not in after,(path,literal)
                a=data.splitlines(keepends=True);b=after.splitlines(keepends=True);spans=[]
                for kind,i,j,k,l in difflib.SequenceMatcher(None,a,b,autojunk=False).get_opcodes():
                    if kind=='equal':continue
                    start=len(b''.join(a[:i]));end=len(b''.join(a[:j]))
                    spans.append(dict(start=start,end=end,unit='byte',line=i+1,endLine=j,sha256=digest(data[start:end]),replacement=b''.join(b[k:l]).decode(),operation=kind))
                replay=data
                for x in reversed(spans):
                    replay=replay[:x['start']]+x['replacement'].encode()+replay[x['end']:]
                assert replay==after
                assert r['findingIds'] and all(claims[i]['sha256']==r['before'] for i in r['findingIds'])
                total+=len(spans)
                rows(dest,{**r,'group':'guidance','kind':'mixed','mode':r['backup']['mode'],'ranges':spans,'preserve':r['retained'],'callers':sorted(callers[path]),'aliases':sorted(aliases[r['before']]-{r['id']}),'rules':sorted({k for i in r['findingIds'] for k in claims[i]['rules']}),'producer':'2.5/producers.json and 2.2/references.jsonl','review':'independent decision required'})
    proof=dict(applied=False,approval=False,count=len(paths),ranges=total,recovery=rec['seal'],restore='all sealed bytes matched, isolated patch and machine replay both matched',sha256=pin(out41/'guidance.jsonl'),preserveChecks=sum(map(len,held.values())),absenceChecks=sum(map(len,absent.values())),gaps=['No semantic acceptance from syntax or literal checks.','Static relative import candidates exclude shell and documentation, see 2.2 and 2.5.','Independent review pending including caller scope, imported statuses, live held outputs and historical aliases.'])
    (out41/'guidance-proof.json').write_text(json.dumps(proof,indent=1))
    print(proof)
if __name__=='__main__':verify()
