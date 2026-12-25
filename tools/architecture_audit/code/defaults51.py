from pathlib import Path
import hashlib,json,subprocess,re
base=Path('private/architecture-audit')
def h(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def records(p):return list(map(json.loads,p.read_text().splitlines()))
manifest=base/'4.1/operations-defaults.jsonl'
log=manifest.parent/('application-'+h(manifest)+'.jsonl')
assert h(log)=='8a14c23aa20a63c40e22d09c3950df1836bc998e9b68b4b15d95825d3f38bda0'
verified={r['id']:r for r in records(log) if r['state']=='verified'}
b=base/'4.4';prior=b/'breakage-final.json';supp=b/'breakage-supplement.json'
assert h(supp)=='427471de32130ca822724777d1d17e5b5b19c75e3d3b004372275cd8307b45b9'
d=json.loads(prior.read_text());old=set(d['affectedChecks']);checks=set(old)
impact={}
for r in records(manifest):
 k=r['path'];p=Path(k);assert p.resolve()==p.absolute() and p.parts[0]=='game'
 assert h(p)==r['after']==verified[r['id']]['after']
 subprocess.run(['node','--check'],input=p.read_bytes(),check=True)
 s=p.read_text()
 assert not re.search(r'\b(startLevel|hitDie|visibleActors|sheetFrom|combat.refresh|function inventory|function member|function measure|function initial|optionKeys|function party)\b',s),p
 if p.name=='client.js':assert all(t in s for t in ['.previous','world.revision','world.house75','LAYOUT_MISMATCH'])
 if p.name=='world.js':assert all(t in s for t in ['throw Error(\'Retired expedition gameplay\')','Expedition replay diverged','Invalid expedition save','function objective'])
 if p.name=='world72.js':assert "throw Error('Retired campaign renderer')" in s
 q=subprocess.run(['rg','-l',re.escape(p.name)+r'\b','tests','-g','*.cjs','-g','*.js','-g','*.py','-g','*.sh'],capture_output=True,text=True)
 assert q.returncode in (0,1)
 touched=set(d['dependencies'][k]['affectedChecks'])|set(q.stdout.splitlines());checks.update(touched)
 impact[k]=dict(after=h(p),ranges=len(r['ranges']),checks=sorted(touched),findings=[1,2,9,11,12,13,17,20])
assert len(verified)==len(impact)==7 and sum(r['ranges'] for r in impact.values())==12
for r in d['missingImports']:
 assert not Path(r['missing']).exists() and '/expedition-demo.cjs' in Path(r['consumer']).read_text()
assert len(d['missingImports'])==7
report=dict(prior=h(prior),supplement=h(supp),journal=h(log),impact=impact,validation={k:h(base/'4.1'/k) for k in ['projection-facts.json','projection-retention.json']},addedChecks=sorted(checks-old),checks=len(checks),missingImports=d['missingImports'],status='7 files, 12 spans. Client level default removed. Legacy sheet, gear, card and pugilist projections no longer derive state or filter actors. Mine and campaign renderer explicitly throw. No additional selection or restore path. Earlier seven broken test imports unchanged. No runtime, release or data access.',conditions='Require matching party, equipment, quantities, costs, pending growth, effect timers, exact HP, ammo, slots and checkpoint digest through each legal departure, interruption, resume and return. Preserve historical assertions separately. Missing prior dependencies must fail before any write. Keep inert puzzle and combat data. Public test filenames are conservative impact candidates only.')
out=b/'breakage-defaults.json';out.write_text(json.dumps(report,indent=2)+'\n')
print(h(out),len(checks),sorted(checks-old)[:12])
pub=Path('evidence/production/architecture-audit/4.4')
(pub/'defaults.md').write_text(f"""# 4.4 · Legacy projection removal

Verified seven files and twelve spans against the application journal. All parse. Retired gameplay and rendering explicitly refuse entry. The seven earlier missing imports are unchanged. The check index now contains {len(checks)} possible dependencies, including literal filenames. No application ran.

Recovery must prove historical heads, ownership, remaining inventory, timed effects and actor resources independently of current gameplay. The next release remains blocked.

Private evidence SHA-256 `{h(out)}`.
""")
