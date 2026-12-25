"""5.1. Join reviewed requirements to frozen evidence. Never execute a gameplay module."""
from pathlib import Path
import json,hashlib
root=Path('private/architecture-audit')
def read(name):return json.loads((root/(name+'.json')).read_text())
def pin(f):return hashlib.sha256(Path(f).read_bytes()).hexdigest()
assert 'accepted' in read('4/removal-proof')
b=read('4.4/breakage-final')
assert pin(root/'4.4/breakage-final.json')=='6a3ac152556af0ad46b9907a5b067531aba9614abe24c3fb1b8c8b1d38114848'
a={}
def owner(name,worker,interface,caller,state,data,migration):
 a[name]=dict(worker=worker,interface=interface,caller=caller,state=state,allowed=data,migration=migration)
C,I,U='code76','inventory76','guidance76'
owner('session',C,'campaign/dm-house43.cjs start/restore/options/choose/view/head. Only choose publishes next command head. campaign/session-desktop40.cjs reader presents the same session.','campaign/offline/runtime/entry.cjs handle/resume via bound engine, desktop.open','One play, actor IDs and party, full members and sheets, bag ownership and quantities, facts by place, XP, clock, effects, awards, journal, RNG, costs, pending and combat.','Validated creator build or checkpoint, preferences, authored initial site, operation with expected head and offered ID.','Restore exact prior head first. World revision added only on accepted command. Never reconstruct actors at crossing or apply starter grants on resume.')
owner('creation',C,'campaign/game-runtime.cjs characters and game/house-members.js creator2.members via dm-house-events43.start and dm-house-awards43 growth','dm-house43.start, growth via choose','session.play members, sheets, build histories, grants and selection state','Creator version, full legal build choices, earned progression and shared rule settings','Keep historical selections and pending choices, including above current creation limits. No progression prerequisite for movement.')
owner('ability',C,'campaign/session-powers43.cjs actions/commit/resolve via dm-house43.options/perform and dm-house-battle43.advance, using spell-session, mystic10, session-rest43 and session-volley','session.choose plus view and encounter offers','session owns all actor resources, spent items, spells, features, saves, conditions and concentration','Shared price and grant tables, actual actor, phase, target, range, line of sight, time, rules. No campaign capability lists.','Preserve resources and costs, expose every earned ID as actionable, passive, pending or unavailable with specific reason. Preserve globally unsupported choices incl Clairvoyant level five exclusion.')
owner('encounter',C,'campaign/dm-house-incidents43.cjs trigger/options/arrive/run/finish and dm-house-battle43.advance','session.perform, arrival and timed events','Same scene and actors, initiative, movement, enemy HP, turn budgets, reaction and outcome','Validated actor stat facts, hostility triggers, effects, terrain, spawn and objective','Restore exact pending turn without reroll, reset or relocation. Require complete sourced stat inputs.')
owner('interaction',C,'campaign/dm-house-rooms43.cjs localOptions/interact/possession/carried and dm-house-events43 die/tick','session.options and perform','Session-owned geography, doors, NPC, journal, item stacks and flags','Typed authored predicates and effects, dialogue, objectives, checks, costs and interaction points','Namespace facts by stable content id and preserve shared party effects across every move.')
owner('travel',C,'campaign/dm-house-crossings43.cjs bind/plan/steps/land/advance/commitPath/operations and dm-house43.walkGraph','session.options and perform, offline walk from local.travel','Session positions of party, floor, endpoint and pending movement. House ending is local outcome only.','Oriented endpoint pair, explicit one-way flags, witnessed geometry, locks and local conditions','Restore saved side before movement. Never cross by opening a save. Keep survivor count, pending advancement, statuses, elapsed costs, return landing and resolved facts.')
owner('content',C,'campaign/shared-world/index.cjs compile(load()) via dm-house43.reader and dm-house-sources43','session and room projection','Immutable schema v1 namespaced places, transforms, edges, actions, events, encounters, art and provenance digest','Data-only catalog66, compiler64 verification, interiors74, world72.environment, verifyFronts, House verified geometry, Mine manifest and inert facts. No functions, eval, reducers, alternate menus or actor grants.','Validate all references, counts and omissions against pinned originals. Explicit version mapping for renamed IDs. Refuse incomplete inputs.')
owner('bundle',I,'campaign/shared-world/data.cjs load() and campaign/offline/runtime/bundle.cjs shim, game/build.cjs','House reader, worker and desktop','Separate identical compiled data revision on both sides','Verified public declarative data and canonical modules only','Keep existing 69-file identity. Review each changed reader41 source pin before edits. Retain authentic old inspector. No blanket rehash.')
owner('frame',C,'campaign/room-house43.cjs bind.project/room/present/stride via session-desktop40 reader','session.view/observe/scene','Immutable derived frame, never a writer','Verified assets, occupancy, discovered geometry, visible object bindings and existing state','Preserve old view identity and HUD. Add frame.worldId and floorId stable across adjoining rooms.')
owner('ui',U,'game/session-ui.js CampaignUI.display(fresh,continuous), RoomView.mount, object-session, object-hud, combat-hud, combat-tracker, room-orbit, room-travel, minimap','game/campaign-app.js, creator-ui, worker response and local.travel','Transient camera, selected actor, Back stack, overlays, walk reach and animation only','v.actor/companion/sheet, actions with unique id/label/verb, cost, target and confirm rows, encounter, combat.v1, frame.orbit/floor.world, v.unavailable[{actor,id,label,phase,reason}], unfiltered counters/features/rituals','Discard stale presentation on revision change. No static class lists or action filtering. No campaign-specific controls.')
owner('storage',I,'campaign/offline/worker.js journal(play,{a,b,before,after}), engine.bind(dm,generation).inspect(cp)/entry(cp,q) -> {row,next}, phone.commit','game/house-offline.js, campaign/offline/runtime/entry.cjs handle(q,options) and resume(cp,width,options)','Checkpoint v2 reader/rules/generation/play/revision/snapshot{play,adapter,head,state,draft,effects,initialRules?}/prefs/digest. Atomic prior, mirror and outbox.','Verified operation ID, expected revision and digest, local envelopes only','CAS entire envelope once per operation. Preserve seen keys, offsets, part, reports, conflicts and backups. Interrupted writes retain exact previous checkpoint.')
owner('recovery',I,'game/content-packs/compat.js and campaign/session-backup40.cjs verified format inspectors before session.restore','explicit recovery, worker resume, desktop import','Immutable originals and prior generations. Separate candidate until fully validated.','Pinned format, parent, receipts, content generation and exact progress evidence','Map losslessly to session or quarantine with visible reason and untouched export. No accepting digest alone, invoking old gameplay, mutating original, merging independent plays or silently starting over.')
owner('transport',I,'game/zero-link44.js, campaign/offline sync, session-desktop40 verified store intake','worker outbox and explicit recovery','Acknowledgments, immutable receipts and report queue only','Authorized same-play contiguous operations or explicitly permitted old reader','Offline play never waits. Keep backup direction and incompatible-reader identity. No network play fallback.')
owner('gate',U,'5.2 independent contract, reachability, mutation and phone checks','task review, build gates and integration owner','Separate signed-off evidence bound to inputs and artifacts','Synthetic profiles, real client and reviewed ground truth','Retire stale expectations individually. Preserve proof and recheck changed dependencies.')
owner('package',I,'game/build.cjs, android/build.sh, release.sh, publish.py, push.py, campaign/offline/release stage and unit, mapmaking/v2/release/manage.cjs','all assembly, staging and deployment paths','Artifact identity and release gate only','Reviewed matching source, reader, data, UI and service manifests','Keep release, alternate writers and delivery held until independent approval. Preserve signing, service, rollback, storage and pairing identities.')
rows=[
('ability creation session ui','Both seats at matched levels and phase across House, Village, Mine. Test preferences and earned Exaltation 1 psi to 6 temp, Soothing Presence, Blast and Brace. Compare legal targets, disabled reasons, costs and replay.'),
('travel interaction frame ui','Unresolved lawful exit to E7, return before and after settlement. Test paired entrances, one survivor, locked/hidden/one-way, defeat, stop, approach, resume and exactly one charge.'),
('gate content','Resolve stale class and power pins and lazy imports against actual source. Reject opaque or missing handlers.'),
('package bundle','Test isolated normal, fixture and catalog assembly, reject stale or missing sources before HTML.'),
('package','Disconnected signed-release path checks reject mismatch or bypass before signer or transfer.'),
('package transport','Disposable desktop stage and rollback selectors reject wrong reader, content or service before install.'),
('ui session creation','Fresh offline first launch, existing bookmark, create and resume each authored entry. No empty shelf or duplicate writer.'),
('ui bundle','Partial catalog refused before mount, Back, cleanup, home and retry safe.'),
('storage travel transport','Cross offline with pending rows, repeat operation, interrupt, restart, reconcile once, compare head and party.'),
('content bundle','Verify each manifest and authored fact, reject embedded gameplay, bad references or unbound authored effects.'),
('ui frame interaction encounter ability travel','Both phone widths inspect sheet, gear, journal, walk, fight, turn, playback and Back on same scene. No camera jump or double commit.'),
('recovery content','Mine and pack synthetic valid fixtures round trip all facts, reject each corrupted field and unsupported history without write.'),
('storage recovery transport','Primary/prior divergence, stale digest, old reader and nonempty outboxes including partial upload survive resume, conflict and interrupted upgrade.'),
('recovery','Field history missing proof refuses backup and restore before target creation. Validate witnessed resolved state before conversion.'),
('recovery session','Historical street, market, tactical and desktop resumes map once or retain exact export with reason. No alternative startup.'),
('recovery','Exercise Bell, Square, relay, area, tabletop and expedition envelopes including truncated histories and unknown versions.'),
('gate','Assign every stale test to a current requirement. Missing imports fail checks until assertion port or documented retirement.'),
('recovery storage','Verify area and tactical current and previous generations independently. Bad current cannot erase valid prior.'),
('recovery transport','Desktop history missing turn, receipt mismatch and forged parent must not advance or overwrite progress.'),
('transport recovery','Phone upload only. No reverse autofill, no invented download. Preserve confirmed and pending backups.'),
('gate recovery','Draft boot and generated controllers absent, retain isolated historical data with no playable import.'),
('storage ui','Disconnect, lose storage or worker and open bookmark. Explicit local recovery or retry, zero remote reservation.'),
('transport recovery','Only explicit incompatible verified resume. Reject reserved, faulty or unverified records and turn submission.'),
('gate package','Archived launchers cannot create a replacement client or satisfy acceptance.'),
('package transport','Unauthorized old selector, missing approval or stale bytes must block offline transfer fixtures.'),
('travel ui','Grid tap, street optional joystick only, approach either end, stop and return. No legacy planner or extra crossing.'),
('gate package','Search active trees and reachable regeneration paths for renamed or archived players. Accept inert proof only.')
]
assert len(rows)==len(b['journeys'])==27
findings=[dict(x,id=i,primary=o.split()[0],interfaces=o.split(),check=t) for i,(x,(o,t)) in enumerate(zip(b['journeys'],rows),1)]
assert all(k in a for f in findings for k in f['interfaces'])
bygroup=dict(legacy=[1,2,11,15,16,18,19,26],field=[10,14],threshold=[2,9,13],desktop=[11,19],dispatch=[4,7,8,22],expedition=[1,11,12,20],mine=[10,12],standard=[1,2,10,11,12])
owners={k:bygroup[g['group']] for g in b['impactGraph'] for k in g['owners']}
paths={k:owners.get(k,([21,27] if k.startswith('draft/') else [17,24] if k.startswith('tests/') else [4,5,6,25,27])) for k in b['dependencies']}
checks={k:sorted({17}|{n for path,r in b['dependencies'].items() if k in r['affectedChecks'] for n in paths[path]}) for k in b['affectedChecks']}
cap={r['id']:dict(group=r['group'],authority='creation' if r['group'] in ['build and growth','presentation','equipment choices','spell selection','feat source','conditional grant'] else 'ability',test=1,baseline=r['disposition']) for r in read('3.2/comparison')['results']}
assert len(cap)==2049 and len(paths)==114 and len(checks)==541
p=Path('campaign/adventures/pool-road-preview')
pack=json.loads((p/'pack.json').read_text())
pins=[root/(n+'.json') for n in ('4/removal-proof','4.4/breakage-final','3.1/groups','3.2/comparison','4.1/inert')]+list(sorted(p.glob('*.json')))+[Path(x) for x in ['campaign/adventures/mine/manifest.json','game/expedition65/data.js','tests/world75-party.cjs']]
scope={
 'House':'Keep verified geometry, hidden and witnessed conditions, actors, all continuing effects and consequential state. Portico outside seats join actual E7. No story or level gate. Continue unsettled, preserve outcome on return.',
 'Village':dict(source='pool-road-preview only. Admit all rows and verify compiled interiors, art, all surveys and bindings. No claimed content beyond the authored preview.',counts={k:len(v) for k,v in pack.items() if isinstance(v,list)},actions=len(pack['gameplay']['actions']),join='E7 exterior at village-1 [99,45], raw:25. Preserve inspect action and blocked facade x100–107 y41–46. Distinct open companion seat, check [98,45]. Return via same frontage to matching portico with paired orientation. Do not use general spawn [117,61].',combat='Retain pack.encounters by ID including source, cost, gate, location and effects',gap='First clash only in camp-1. Verify supplemental 2014 Bandit stats, speeds, senses, saves and initiative basis. Require verified matching source before using those fields, retain authored numbers and predicates. Verify portico reverse transform and collision clearance.'),
 'Mine':'Independent entry, no invented adjacency. Preserve all six areas and authored returns, original start, components, hazards, DCs, tool checks, weapons and reload, gates, treasure, crafting, spells, all 14 encounter variants, 12 potions and 10 jewels, attribution and license. Verify every inert fact against authored pack and original provenance. No class defaults or old combat reducer. Restore exact current position and pending state.',
 'future':'Use same declarations, session, worker, frames and UI. Reject scripts and unresolved inputs. No reader-specific play dispatch.'}
out=dict(task='5.1',status='proposal pending independent acceptance and refreshed removal proof',pins={str(k):pin(k) for k in pins},contracts=a,findings=findings,sourceFindings=paths,checkFindings=checks,blockedImports=b['missingImports'],capability=cap,scope=scope,
 controls={'5.2':'Before edits reject renamed fork, split writer, missing action, stale build, forged completion, skipped review and sample-only proof. Pass pure reader, legal lock and valid data. Guard all paths independently.',
 '5.3':'One real client journey offline from prior House checkpoint to E7, interior use, legal travel to camp fight and back to House, stop and resume both sides, compare full state, phase and adjacent stamps. Inspect actual 320 and 390 frames. No expansion until accepted.',
 '5.4':'Apply to complete authored scope and every affected consumer. All ID rows compare grant, applicability, execution and cost across content in both seats. Verify recovery separately by format. Presentation values including empty alignment are inputs only.',
 '5.5':'Independent real-client and worker review on fresh evidence. Hold all unresolved losses. Reconcile each baseline check to direct tests. No release authorization here.'},
 travel='local.travel({op:walk,play,width,stamp,choice,target,operation},limit) -> {reply,reach}. Stop via reach. trail stepReceipt chain with adjacent stamps. Path and Stop without walking message. Fixed camera and scenery per same floor. Visible target and label share action. No crossing on pass, cancel or rotation.')
dest=root/'5.1';dest.mkdir(parents=True,exist_ok=True)
f=dest/'contracts.json'
updated=read('4/removal-proof')['accepted']
if updated:
 delta=read('4.4/breakage-supplement')
 archived=dest/'contracts-pre-supplement.json'
 if not archived.exists():
  assert pin(f)==delta['contract']
  archived.write_bytes(f.read_bytes())
 assert pin(archived)==delta['contract']
 assert pin(root/'4.4/delta51-actual.json')==delta['actual']
 assert pin(root/'4/removal-proof.json')=='82e3d3c85ea707fb307a3c13cb2cb3861fc164a495c61112139117f2834fe0b7'
 assert read('5.1/ui-review')['controls']['affectedChecks']==len(checks)==541
 assert set(x['consumer'] for x in b['missingImports'])<=set(checks)
 out['coverage']='541 distinct affected checks including the seven imports of the retired demo. An interim 548 count matched world.json and client.json as JavaScript via filename prefix. Exact extension matching excludes all seven false positives. Both supplemental passes add zero checks.'
 for k in ('5.1/ui-review.json','4.5/supplemental-decision.json','4.4/breakage-defaults.json','4.1/projection-retention.json','5.1/bandit.json','4.4/breakage-supplement.json','4.4/delta51-actual.json','5.1/frontage.json','5.1/reader-review.json','5.1/contracts-pre-supplement.json'):
  out['pins'][str(root/k)]=pin(root/k)
 for row in read('4.4/delta51-actual')['results']:
  path=row['path'];assert row['actual'] and pin(path)==row['after']
  out['pins'][path]=row['after']
  extra=delta['impact'][path]
  paths[path]=sorted(set(paths.get(path,[])+extra['findings']))
  for k in extra['checks']:checks[k]=sorted(set(checks[k]+extra['findings']))
 defaults=read('4.4/breakage-defaults')
 assert defaults['checks']==541 and defaults['supplement']==pin(root/'4.4/breakage-supplement.json')
 for path,extra in defaults['impact'].items():
  assert pin(path)==extra['after']
  out['pins'][path]=extra['after']
  paths[path]=sorted(set(paths[path]+extra['findings']))
  for k in extra['checks']:checks[k]=sorted(set(checks[k]+extra['findings']))
 stats=read('5.1/bandit')['supplement']
 foe=next(x['foe'] for x in pack['encounters'] if x['id']=='insult')
 assert all(foe[k]==(stats|stats['melee'])[k] for k in ['ac','hp','attack','damage'])
 assert {k:(v-10)//2 for k,v in stats['scores'].items()}==stats['modifiers']
 out['scope']['Village']['gap']='Use approved SRD 5.1 supplements for missing required fields only. Preserve authored melee, no ranged equipment. Verify reverse transform, collision clearance, and same-world combat.'
 findings[7].update(status='expected removal',source='4.4/breakage-supplement.json',impact='Partial catalog no longer receives home, cleanup or Back events. No shared campaign menu until the canonical UI is mounted.',condition='Use one validated menu and refusal surface even with partial content.')
 out['status']='Proposal for independent 5.1 review after renewed 4 acceptance'
 out['scope']['Village']['encounterProof']='5.1/frontage.json confirms Bandit attack, damage, AC and HP. 5.1/bandit.json confirms matching Wizards 2014 baseline, crossbow retained for provenance only.'
 out['scope']['Village']['landingProof']='5.1/frontage.json and tests/world75-party.cjs'
 assert len(paths)==115
f.write_text(json.dumps(out,indent=2)+'\n')
pub=Path('evidence/production/architecture-audit/5.1');pub.mkdir(parents=True,exist_ok=True)
(pub/'receipt.md').write_text(f"""# 5.1 · Shared gameplay contracts

Proposal for independent review. {'The renewed removal decision is pinned.' if updated else 'The prior removal decision is under renewed review.'} No implementation or release is authorized by this receipt.

The contract links {len(findings)} findings, {len(paths)} source dependencies, {len(checks)} affected checks and {len(cap)} catalog identities to responsibilities and direct checks. Catalog identities include presentation data. The shared session owns each turn. The worker commits once and the UI displays the same offers and movement in every campaign.

{'The Village preview matches the [2014 SRD 5.1 Bandit](https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1.pdf#page=396). Retain authored melee only. Reverse landing still needs verification.' if updated else 'The Village preview needs verified missing combat statistics and reverse landing checks.'} Mine requires conversion of complete authored effects and recovery checks. Existing content limitations remain explicit. Prior reader pins need individual review. Runtime and visual verification remain pending.

Regenerate using `python3 -B tools/architecture_audit/code/contracts.py` against the reviewed evidence. Private contract SHA-256 `{pin(f)}`.
""")
(pub/'automation.json').write_text(json.dumps([dict(task='5.1',repeat='Cross-reference changed dependencies, blocked tests and ability IDs against ownership decisions',solution='Generate contract indexes from pinned evidence with drift checks',status='implemented'),dict(task='5.1',repeat='Revalidate changed source bindings and current evidence at handoff',solution='Check authoritative revisions, independent acceptance and matching artifacts at each gate',status='proposed')],indent=2)+'\n')
print(pin(f))
