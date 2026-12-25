"""Verify only the newly scoped 4.4 delta without executing application code."""
from pathlib import Path
from hashlib import sha256
import re,subprocess,json
base=Path('private/architecture-audit')
h=lambda d:sha256(d).hexdigest()
results=[]
for key in ['inactive','visibility']:
 ledger=base/'4.1'/('projected-'+key+'.jsonl')
 for x in map(json.loads,ledger.read_text().splitlines()):
  file=Path(x['path'])
  assert file.parent==Path('game') and file.is_file() and not file.is_symlink()
  b=file.read_bytes();actual=h(b)==x['after']
  if not actual:
   assert h(b)==x['before']
   for r in sorted(x['ranges'],key=lambda r:-r['start']):
    i,j=r['start'],r['end']
    assert h(b[i:j])==r['sha256']
    b=b[:i]+r['replacement'].encode()+b[j:]
   assert h(b)==x['after']
  subprocess.run(['node','--check'],input=b,check=True)
  text=b.decode()
  forbidden={'creator-ui.js':r'expeditionLevel|expeditionTitle|expedition\|\|','object-session.js':r'capabilities','session-ui.js':r'CampaignShelf66|\bcatalog\b','pack-adventure66.js':r'\bstartLevel\b|function local\(|rules\.visible|\bleader\s*=','gameplay67-engine.js':r'function visible\(|\bleader\s*=|\bavailable\s*=|\boffer\b'}
  assert not re.search(forbidden[file.name],text),file
  if file.name=='pack-adventure66.js':
   assert all(c in text for c in ['p.version===2?gameplay.bind','function capacity','layouts.get','Pack replay diverged','expected(s)','check(x)'])
  if file.name=='gameplay67-engine.js':assert 'Unsupported gameplay version' in text and 'Retired gameplay binding' in text
  results.append(dict(path=str(file),ledger=h(ledger.read_bytes()),actual=actual,after=h(b),ranges=len(x['ranges'])))
assert len(results)==5
actual=all(row['actual'] for row in results)
out={'task':'4.4','actual':actual,'results':results,'risks':['Previously dormant catalog hooks no longer route Back, cleanup or menu actions. Startup requires shared entry.','Former optional HUD suppressions removed. Current shared availability labels and static counters still need authoritative 5.3 view.','Creator draft compatibility key remains. Revalidate source rule preferences, level and gear before first use.','Catalog capacity and format checks retained. Existing broken routes, combat and replay prevent approval. Version-two binding explicitly refuses. No restore via condemned gameplay.'],'scope':'Exact proposal after hashes, JS syntax, selection, UI suppression and retained validation. No runtime or recovery success inferred.'}
f=base/'4.4'/('delta51-'+('actual' if actual else 'projection')+'.json')
f.write_text(json.dumps(out,indent=2)+'\n')
print(f,h(f.read_bytes()),[r['actual'] for r in results])
if actual:
 m=base/'4.1/operations-inactive.jsonl'
 log=m.parent/('application-'+h(m.read_bytes())+'.jsonl')
 assert h(log.read_bytes())=='54ea0c3258aeaadd66ed101eb8768dec0661ae137f7c0082ae8b440d2ebbe420'
 current={r['path']:r for r in results}
 verified={r['id']:r for r in map(json.loads,log.read_text().splitlines()) if r['state']=='verified'}
 assert len(verified)==len(current)
 for r in map(json.loads,m.read_text().splitlines()):
  assert current[r['path']]['after']==r['after']==verified[r['id']]['after']
 prior=base/'4.4/breakage-final.json';d=json.loads(prior.read_text())
 assert h(prior.read_bytes())=='6a3ac152556af0ad46b9907a5b067531aba9614abe24c3fb1b8c8b1d38114848'
 missing=d['missingImports']
 assert len(missing)==7
 for r in missing:
  assert r['missing']=='campaign/expedition-demo.cjs' and not Path(r['missing']).exists()
  assert '/expedition-demo.cjs' in Path(r['consumer']).read_text()
 checks=set(d['affectedChecks'])
 impacts={}
 for path in current:
  textrefs=subprocess.run(['rg','-l','-F',Path(path).name,'tests','-g','*.cjs','-g','*.js','-g','*.py','-g','*.sh'],capture_output=True,text=True)
  assert textrefs.returncode in (0,1)
  old=d['dependencies'].get(path,{})
  impacted=sorted(set(old.get('affectedChecks',[]))|set(textrefs.stdout.splitlines()))
  impacts[path]=dict(checks=impacted,findings=[1,7,8,11,22] if 'ui.js' in path or 'object-session' in path else [3,8,10,12,17])
  checks.update(impacted)
 contract=base/'5.1/contracts.json';c=json.loads(contract.read_text())
 pins={k:h(Path(k).read_bytes())==v for k,v in c['pins'].items() if not k.endswith('4/removal-proof.json')}
 assert all(pins.values())
 add=sorted(checks-set(d['affectedChecks']))
 x=dict(prior=h(prior.read_bytes()),actual=h(f.read_bytes()),journal=h(log.read_bytes()),verified=len(verified),ranges=sum(r['ranges'] for r in results),unchangedMissing=missing,impact=impacts,newPotentialChecks=add,totalPotentialChecks=len(checks),contract=h(contract.read_bytes()),unchangedContractInputs=pins,refresh='4/removal-proof.json requires independent acceptance after supplemental journal.',status='Supersede prior finding 8. Absent shelf no longer routes home, cleanup or Back. New menu integration remains blocked. Findings 1, 3, 7, 10, 11, 12, 17 and 22 remain open. Existing shared availability annotations are a UI limitation. Retired gameplay visibility no longer binds. Capability suppression arguments no longer accepted. Retain all recovery and historical validation barriers. No new active code or imports added.',limits='Earlier import graph plus explicit public test filename references. Potential impacts only, no runtime checks.')
 report=base/'4.4/breakage-supplement.json';report.write_text(json.dumps(x,indent=2)+'\n')
 print(h(report.read_bytes()),len(add),len(checks))
 pub=Path('evidence/production/architecture-audit/4.4')
 (pub/'supplement.md').write_text(f"""# 4.4 · Supplemental review

Verified all five current files and 20 ranges against the removal record. All five parse. The seven prior imports still target the same missing test dependency. Explicit filename references add {len(add)} potential checks to the prior list, for {len(checks)} in total. These are dependencies, not observed failures.

The old optional catalog no longer handles menu actions. The removed campaign selectors and visibility branches no longer run. Shared menu integration, availability, validation, travel and recovery remain open. The reviewed contract inputs match apart from the removal decision, which needs fresh independent approval. No gameplay, packaging or recovery execution.

Supplement SHA-256 `{h(report.read_bytes())}`.
""")
 (pub/'automation-supplement.json').write_text(json.dumps([dict(task='4.4',repeat='Reconcile each new source digest, historical missing imports and affected checks',solution='Run scoped delta51.py against the application journal and baseline',status='implemented')]))
