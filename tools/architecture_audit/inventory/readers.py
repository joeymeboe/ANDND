"""5.1 static contract inventory. No archive unfolding, imports of game code or private session data."""
import re,json,os,stat,hashlib
from pathlib import Path
os.umask(0o077)
root=Path.cwd()
base=Path('private/architecture-audit')
dest=base/'5.1/reader-review.json'
def require(ok,msg):
 if not ok:raise ValueError(msg)
def sha(b):return hashlib.sha256(b).hexdigest()
allowed={'4.1/inert.json','4.1/retained-facts.json','4.1/field-fixture.json','4.1/recovery-v4.json','4.4/breakage.json'}
def read(name):
 p=Path(name)
 require(str(p.relative_to(base))in allowed if p.is_relative_to(base) else p.parts[0] in {'campaign','game','tests','android'},'scope')
 require(p.resolve()==root/p and stat.S_ISREG(p.lstat().st_mode) and p.lstat().st_nlink==1,'metadata')
 return p.read_bytes()
def obj(name):return json.loads(read(name))
def ref(name):return dict(path=str(name),sha256=sha(read(name)))
def pins():
 records=[]
 for name,pin in obj('campaign/offline/runtime/reader41.json').items():
  require(re.fullmatch(r'(campaign|game)/[a-zA-Z0-9_./-]+\.(js|cjs|json)',name),'unknown input')
  data=read(name);target=pin if isinstance(pin,str)else pin['sha256']
  kind='exact'
  if name=='campaign/session-desktop40.cjs':
   marker=b'// The Android document bridge'
   require(marker in data,'service boundary')
   kind='pre-service prefix';data=data[:data.index(marker)]
  elif not isinstance(pin,str) and sha(data)!=target:
   kind='released delta';require(sha(data)==pin['source'],'unreviewed source')
   lines=data.decode().split('\n')
   for at,n,add in reversed(pin['edits']):lines[at:at+n]=add
   data='\n'.join(lines).encode()
  records.append(dict(path=name,contract=kind,matched=sha(data)==target,expected=target))
 return records
def pack(name,role):
 d=obj(name)
 return dict(**ref(name),role=role,id=d['id'],version=d['version'],revision=d['revision'],counts={k:len(d[k])for k in ['areas','links','items','npcs','events','encounters','sources']})
def report():
 reviewed=pins()
 village='campaign/adventures/pool-road-preview/'
 manifests=[dict(**ref('campaign/adventures/'+k+'/manifest.json'),reader=obj('campaign/adventures/'+k+'/manifest.json')['reader']) for k in ['death-house','pool-road-preview','mine']]
 defs=[pack(village+'pack.json','authored Village baseline')]
 defs.extend(pack('campaign/compiler64/'+k+'.json','authoring control only')for k in ('control','alternate'))
 defs.extend(pack('tests/fixtures/gameplay67/'+k+'.json','disposable declarative test only')for k in ('vault','powder','cistern','reed'))
 mine=obj(base/'4.1/inert.json')
 require(len(mine['fixtures'])==2 and all(r['revision']=='mine-2014-v1' and len(r['party'])==2 for r in mine['fixtures']),'mine fixture')
 generation=re.search(rb"const generation='([a-f0-9]{64})'",read('campaign/offline/pack/read.cjs')).group(1).decode()
 review={
 'scope':'5.1 design review. No player storage or campaign secrets inspected. No runtime, build, service or fixture execution. No executable recovered.',
 'contractOwners':{'code76':['campaign/dm-house43.cjs','campaign/game-runtime.cjs','campaign/room-house43.cjs','campaign/session-desktop40.cjs','canonical commands, world and rules'],
 'guidance76':['game/session-ui.js','creator and player controls','ownership and acceptance checks'],
 'inventory76':['game/build.cjs','campaign/catalog66/index.cjs','campaign/offline/build-worker.cjs','campaign/offline/runtime/{bundle,entry}.cjs','campaign/offline/worker.js','campaign/offline/{sync,pack} adapters','migration, packaging, local transport and recovery fixtures']},
 'pins':dict(generation=generation,identity=ref('campaign/offline/pack/format.cjs'),contract=ref('campaign/offline/runtime/reader41.json'),reviewed=reviewed,changed=[r['path']for r in reviewed if not r['matched']]),
 'authored':dict(manifests=manifests,definitions=defs,world=ref(village+'world.json'),surveys=len(obj(village+'world.json')['surveys']),interiors=ref(village+'interiors.json'),sites=len(obj(village+'interiors.json')['sites']),mineAreas=len(mine['pack']['areas']),mineCredit='Gunpowder & Goblins by Louis Lucien, CC BY-SA 3.0. Preserve attribution and notices.',mineFixtureCount=len(mine['fixtures']),mineDataOnly=['4.1/inert.json#pack','4.1/inert.json#tables','4.1/inert.json#fixtures','4.1/inert.json#license'],sourceFacts=[ref(base/name) for name in sorted(allowed)]),
 'productBoundary':[
 'Keep the signed 69-file House data identity and independent delivery. No client inference of pins. Preserve the existing version, Android package and bookmark/storage keys. Reject drift in the prior reader, including the eight released spell substitutions and desktop service prefix.',
 'The build-time catalog reads only approved manifests and validates authored data. Replace the retired PackAdventure66.create check with validation by the shared owner. Use compiler64.verify, interiors74.compile, world72.environment and verifyFronts. Preserve base revision, old layout compatibility and verified source coordinates. No generated source supplied by a campaign.',
 'Inject the same additive public data dependency into the static worker graph and the desktop source adapter. Keep nonpublic House data out of client HTML. Only a sanitized view and controls cross from the single writer to session UI. No old reducer, side loader, arbitrary module, host fallback or duplicated campaign state.',
 'Retain the independent packaging hold until coordinator review. Review each changed factory, pin and transform explicitly. A successful build does not imply installed-data compatibility.'],
 'house':dict(reader='campaign/offline/runtime/entry.cjs open returns handle, resume, sync. Desktop and runtime both use session-desktop40.open({store,preferences},dm,world). Preserve persisted adapter selection.',
 scope=['v','reader','rules','generation'],checkpoint=['play','revision','snapshot','prefs','digest'],snapshot=['play','adapter','head','state','draft','effects','initialRules?'],engine='sync/engine.bind(dm,generation).inspect(cp) verifies scope, exact state/head, abilities, effects, preferences and derived decision stamp. entry(cp,q) returns row and next. Reject tampered or unknown histories.',
 store='IndexedDB andnd.house.saves.2 version 1 / plays. Key play, [play,1] mirror, [play,2] rotating prior and [play,before-144] one-time rescue. Keep loading cache separate from saves.',
 envelope='data + seal. Preserve all unknown fields plus local, base, queue, offset, part, seen, reports, backups, synced, conflict, keepLocal, incompatible, play.',
 migration=['Verify old bytes and edition first. Restore old head and decision stamp exactly. Do not silently rewrite identity to match new content. If scope differs require registered prior verifier and deterministic successor mapping on both peers. Otherwise keep intact and refuse incompatible writes.',
 'Keep the immutable pre-upgrade envelope under a distinct versioned pin when making the first real change, including a first background receipt. Do not reuse before-144. Retain prior versus current lookups for recovery.',
 'No server required. Prepare proposed next state outside transaction. Foreground worker journal(play,{a,b,before,after}) rechecks both bytes and atomically publishes full envelope, outbox, mirror and rescue in one strict transaction. Wait for tx.oncomplete before success. On abort retain old data, no background overwrite, no export on incomplete writes.',
 'Phone.commit retains operation and digest key, base chain, q, exact dice seed, seen ledger, pending commands and report receipts. Only receipt-acknowledged prefixes drain. Never replay pending rows into state already containing their effects. Preserve partial transfers and conflicts. Reject divergent duplicate IDs, allow exact retry. A movement publishes only reached prefixes.',
 'Session transition is one normal canonical action preserving play, party, history, portraits, inventory, effects, spent uses, clock, positions and pending costs across both directions. Unresolved exits need lawful return. No invented completion gate. Keep incompatible or unresolved outcomes distinct.']),
 'legacy':[
 dict(storage='andnd.adventure.1.<pack>.run.1.<id> or andnd.expedition65.run.1.<id>',shape='{world,looks,digest} digest over exact JSON.stringify({world,looks}). World has version, revision, seed, party, commands, expected and optional pack and house75.',checks='Validate complete envelope, source pin, layout, hero, command order, duplicate operations, linked provenance, expected replay. A syntactically valid expected blob is never trusted state. Preserve original + .previous. Recover only demonstrated torn writes and require explicit recovery before replacing. Keep andnd.backup.73.<storage>.<id> p/s/c markers intact. Desktop party73 backup is archival only, never a gameplay reader.'),
 dict(storage='House-linked Village',checks='Before import authenticate the existing House play, actor pair, revision, head, receipt, layout and command history. Do not merge a divergent branch. Cross-store migration needs a deterministic source digest and idempotent IndexedDB import receipt. Do not mutate localStorage before or after commit. Re-read exact source before activation and quarantine concurrent change.'),
 dict(storage='mine-2014-v1 and standard versions 1/2',checks='Use the shared rules reader to replay verified legacy actions. No inference from untrusted expected output. Hold unsupported histories with recoverable originals. Inert mine tables and two old synthetic fixtures are validation evidence, not automatic solver coverage.'),
 dict(storage='open-field.1 / player37',checks='Preserve validated backup, permits and pinned legacy data. Projected field recovery still refuses the synthetic historical branch. No permissive fallback, new writer or player37 resume until validated mapping exists.')],
 'checks':{'staticInputs':[ref('tests/'+n+'.cjs') for n in ['offline-runtime-pins','offline-sync-recovery','offline-sync-transfer','offline-sync-backlog','offline-sync-worker','offline-snapshot','world73-sync','world74-source','world75-journey-slots','overnight-packs-owner']],
 'excluded':'world75-house-fixture reads an archived journal. Do not run against real or archived player data. Use newly seeded synthetic campaigns only.',
 'cases':['checkpoint round trip and spent powers','old reader, absent and suspended sync','crossing and returning before/after resolution','stale primary or mirror and torn versus incompatible inputs','precommit abort, postcommit lost reply and quota','exact replay and conflicting operation IDs','partial upload and pending report','background receipt racing foreground command','fork resolution and backup preservation','forged expected state, stale layout and malformed permit refusal','desktop/worker projection equivalence and offline phone-sized journey']}}
 return review
if __name__=='__main__':
 data=report();dest.parent.mkdir(exist_ok=True,mode=0o700,parents=True)
 body=json.dumps(data,indent=2,sort_keys=True).encode()+b'\n'
 if dest.exists():require(read_current:=dest.read_bytes()==body,'review changed; retain initial pin and create a separate revision')
 else:
  with dest.open('xb')as f:f.write(body)
 print(sha(body),len(data['pins']['reviewed']),data['pins']['changed'],len(data['authored']['definitions']))
