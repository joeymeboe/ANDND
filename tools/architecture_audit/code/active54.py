"""Triage the assigned 82 callers, keeping the original cohort as rolling joins close."""
from pathlib import Path
from collections import Counter
import json,hashlib,re,zlib
P=Path('private/architecture-audit');D=P/'5.4';O=D/'code'
h=lambda data:hashlib.sha256(data).hexdigest()
digest=lambda p:h(Path(p).read_bytes())
def read(p):return json.loads((D/(p+'.json')).read_text())
def write(id,obj):(O/(id+'.json')).write_text(json.dumps(obj,indent=1)+'\n')
incremental=read('code/incremental');reports=read('ui/impact-audit')['reports']
cohort=read('ui/consumer-impact')['groups']['active']
roster={row['id']:row for rows in cohort.values()for row in rows}
cohortPath=O/'active-roster.json'
if not cohortPath.exists():
 originals=read('inventory/consumer-map')
 for key in list(incremental)+['tests/overnight-tactical-focus.cjs']:
  info=originals[key];roster.setdefault(key,dict(id=key,drift=info['drift'],control='closed separately'))
 assert len(roster)==82,len(roster)
 write('active-roster',roster)
roster=read('code/active-roster')
assert len(roster)==82
index={};out={}
def proof(f):
 path=D/(f+'.json');index[f]=digest(path);return f
def group(names,owner,reason,*files):
 for name in names.split():
  id='tests/'+name+('.py' if name=='parallel-trees' else '.cjs')
  assert id in roster and id not in out,id
  row=roster[id];s=Path(id).read_text();r=reports.get(id,{})
  hints=[x for x in ['ZeroLink','DMConnect','playwright','build.cjs','require.cache','session-desktop40','private/','execFile'] if x in s]
  affinities=r.get('missing',[])
  check=incremental.get(id)
  status='owner coverage only'
  refs=[proof(f) for f in files]
  if check:
   assert check['source']==digest(id) and check['proof']==digest(check['proofFile'])
   status=check['status'];reason2=check['reason']
   refs.append(proof(str(Path(check['proofFile']).relative_to(D).with_suffix(''))))
  else:reason2=reason
  if id in ('tests/expedition-sweep.cjs','tests/production-source/actor_outcomes.cjs','tests/parallel-pilots.cjs'):
   q=read('ui/checks')[id]; f=Path(q['proofFile']);a=json.loads(f.read_text())
   assert a['source']==digest(id) and a['verified'] and digest(f)==q['proof']
   refs.append(proof(str(f.relative_to(D).with_suffix(''))));status='previous scoped execution';reason2=a['observed'][:200]
  if name=='overnight-world-join' and not check:status='proposal verified separately';refs.append(proof('code/active-overnight-world-join'))
  if name in ['overnight-tactical-focus','overnight-diagonals']:status='peer scoped execution'
  if name in ['parallel-trees','world-mesh37','world-terrain37','world-workload38','engine-batch/run','spell-baseline50','spell-census']:status='source affinity'
  out[id]=dict(owner=owner,disposition=status,source=digest(id),drift=row['drift'],testSurface=hints,legacyMemberAffinity=affinities,reason=reason2,proof=refs,blocker=None)
group('movement-prefix expedition-handoff expedition-sweep overnight-world-join','session and replay','Current canonical visitor and command heads.','inventory/checkpoints','code/recovery')
group('optional-rules-host optional-rules-ui optional-rules-integration overnight-diagonals overnight-rules-phone','rule preferences','Preference persistence checked with disposable journals. Old browser setup does not demonstrate the current phone path.','code/active-optional-rules-host','ui/supplement')
group('ask-dm-phone47 overnight-dm-phone overnight-dm-journey overnight-dm-refusals overnight-suggestions','optional DM','Desktop refusal and consent survive separately. The dm-host legacy board member is outside the current mailbox call path. No provider or live transcript exercised.','inventory/supplement-dm-desktop','inventory/supplement-production-dm-projection43','inventory/native-lifecycle')
group('zero44 phone-release43 overnight-packs-transport overnight-packs-panel overnight-packs-phone','offline transport','Local native persistence, linked refusal and pack installation exercised independently. Remote-first play selectors are obsolete. No signing or installed update claim.','inventory/native-lifecycle','inventory/linked','inventory/proof-offline-pack-worker')
group('overnight-routine-host overnight-routine-host-seed overnight-routine-joined overnight-routine-ui overnight-roll-joined overnight-roll-public','journal and roll presentation','History acceptance and stale prefixes are current concerns. Prior patch-injection and desktop UI checks do not show present roll rendering or routine policy.','inventory/capacity','inventory/checkpoints','code/active-expedition-handoff')
group('client65 world73-effects continuous-view unified-view room-travel55 room-object-menu overnight-map-session overnight-scene-sound overnight-carry-phone overnight-magic-flight overnight-magic-furnished','scene and interaction','Original client selectors or test hosts differ. Current mesh/list, real movement, stop, tactical and restored viewport evidence applies only to those controls. Sound, flight and carry variants not individually replayed.','ui/taps','ui/review','code/active-movement-prefix')
group('classes-client44 overnight-appearance overnight-appearance-scenes overnight-portraits overnight-import-source-ui overnight-build-imports-ui overnight-prep-live-ui overnight-racial-ui house-creator-ui43 production-growth-ui43 production-creator-ui41 production-home42 library-ui mystic5-ui overnight-mystic-more-ui','creator and retained sheet','Shared grant and execution census, live class resources and restore. Does not certify every cosmetic, import format or former host selector.','ui/executions','ui/grants','code/inactive','code/recovery')
group('overnight-area overnight-volley overnight-focus overnight-tactical-focus spell-focus overnight-countercharm-ui overnight-magic-encounter overnight-magic-encounter-journey unified-combat unified-projection','combat and targeting','Current shared grouped cost/replay, initiative and hit effects, field activations and actor turn evidence. Historical geometry or patched encounter harnesses are not independent evidence of an active failure.','code/active-overnight-area','ui/probe-overnight-tactical-focus','code/activation','code/riders')
group('overnight-exchange-live overnight-exchange-more overnight-exchange-next overnight-preview-next spell-build/overnight-access-house spell-build/overnight-access-field spell-counter-phone spell-house-phone spell-joined-phone spell-pages spell-pilot spell-options-phone','spell authorization','Current earned, confirmed, held and conditional actions reviewed at grant and resolver boundary. Proposal calculators and old transport setup cannot establish a current grant.','code/spell-reach','code/inactive','ui/registry','code/active-overnight-world-join')
group('parallel-pilots parallel-trees production-source/actor_outcomes engine-batch/run world-mesh37 world-terrain37 world-workload38 spell-baseline50 spell-census','source and isolated fixtures','Source inventory, rehearsal or generator dependency. No current player command shown by this reference. Preserved facts reviewed independently.','code/checks','inventory/runtime')
assert set(out)==set(roster),set(roster)-set(out)
write('active',out)
write('active-index',dict(proofs=index,counts=Counter(x['disposition']for x in out.values()),owners=Counter(x['owner']for x in out.values()),scope='Proof paths relative to private/architecture-audit/5.4 with .json suffix. Owner evidence is scoped, not a pass for an unexecuted historical assertion. A null blocker indicates no observed active regression in reviewed evidence.',inputs={str(f):digest(f) for f in [cohortPath,O/'active.json',O/'incremental.json',Path(__file__)]}))
print(Counter(x['disposition']for x in out.values()))
# Only recommend non-impact where both source identity and the specific path justify it.
prior={x['path']:x['sha256']for x in json.loads((P/'1.5/recovery.json').read_text())['items']}
recs={};criteria=read('ui/criteria')
def unaffected(id,reason,*files):
 hashes={file:digest(file) for file in [id,*files]}
 assert all(prior.get(k)==v for k,v in hashes.items()),hashes
 proofFile=O/('affinity-'+Path(id).stem+'.json')
 proofFile.write_text(json.dumps(dict(id=id,verified=True,observed=reason,source=hashes[id],sealedMatches=hashes,scope='Static input and role comparison only. No old release or alternate gameplay execution.'),indent=1)+'\n')
 recs[id]=dict(status='unaffected',reason=reason,source=hashes[id],proof=digest(proofFile),proofFile=str(proofFile),criterion=criteria[id]['criterion'])
unaffected('tests/parallel-trees.py','Only reads archived roadmap Markdown through the schedule validator. No session or save input.','tests/characters-tree.py')
unaffected('tests/engine-batch/run.cjs','The only actual builder is unchanged public preferences. Tests of reuse, failure injection and progression use temporary synthetic rows, not characters or saved games.','campaign/engine-batch/run.cjs','campaign/engine-batch/report.cjs','campaign/engine-batch/inspect.cjs','campaign/engine-batch/progression.cjs','game/optional-rules.js')
unaffected('tests/world-mesh37.cjs','Historical 0.38 disposable geometry patch comparison uses unchanged SquareMap and renderer. This check cannot activate movement or write a play.','game/square-map.js','game/renderer.js','tests/pinned-android-html.cjs')
unaffected('tests/world-workload38.cjs','0.38 historical workload and optional disposable variant only. Minimap reference selects preview bytes, never the current signed player. No present frame timing conclusion.','tests/pinned-android-html.cjs','tests/production-workload.cjs')
unaffected('tests/spell-baseline50.cjs','Frozen 0.50 inventory redirects census reads to archived code and compares to 0.47. The shared runtime is not the source of those bytes. No claim of archived package availability.','tests/spell-census.cjs')
unaffected('tests/overnight-preview-next.cjs','Patch and writer staged against fixed release64a, not the current cast dispatcher. No current presentation pass inferred.')
write('affinity',recs)
for id,rec in recs.items():
 out[id].update(disposition='unaffected recommendation',reason=rec['reason'],proof=[str(Path(rec['proofFile']).relative_to(D).with_suffix(''))])
 proof(out[id]['proof'][0])
write('active',out)
summary=read('code/active-index');summary.update(proofs=index,counts=Counter(x['disposition'] for x in out.values()),held=digest(O/'held.json'),affinity=digest(O/'affinity.json'))
summary['inputs'][str(O/'active.json')]=digest(O/'active.json')
write('active-index',summary)
print(summary['counts'])
