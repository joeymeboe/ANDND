'use strict';
// Static scope decisions only. Never run an old title, read user storage, or issue approval.
const fs=require('node:fs'),A=require('node:assert/strict'),H=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const dir='private/architecture-audit/5.4/inventory/',read=n=>JSON.parse(fs.readFileSync(dir+n+'.json')),pin=p=>H(fs.readFileSync(p));
const groups=read('pre-retry/consumer-groups'),criteria=read('../ui/criteria'),consumers=read('consumer-map'),scope=read('consumer-evidence');
const wire=read('wire54');
const required=new Map(),records={},proposals={};
for(const kind of ['protected-review','release','release-review'])for(const id of Object.values(groups[kind]).flat())required.set(id,kind);
A.equal(required.size,41);
const worker=read('failed-write'),candidate=read('candidate'),native=read('native-lifecycle'),report=read('warm');
A(worker.verified&&worker.delta===1&&worker.aborts===1&&worker.worker===candidate.artifacts['house-worker.js']);
A.deepEqual(candidate.artifacts,report.artifacts);
A(report.cold&&report.warm&&report.unsignedMatches&&report.desktopFiles===Object.keys(candidate.inventory).length);
A(native.isolated&&native.forceStop&&native.lostAck&&native.matchedHeads===2);
for(const s of ['game/area-store.js','game/bell-save.js','game/area-ui.js','game/square-ui.js','game/tactics-ui.js'])A(!scope.client.includes(s));
for(const s of ['game/legacy-recovery.js','game/session-ui.js','game/house-offline.js'])A(scope.client.includes(s));
function record(keys,decision,reason,links){
 for(const key of keys.split(' ')){
  const id='tests/'+key+(key.endsWith('.py')?'':'.cjs');
  A(required.has(id)&&!records[id],id);
  const source=pin(id),criterion=criteria[id].criterion;
  A.equal(source,consumers[id].source);
  const facts=links.split(' ').map(x=>dir+x+'.json');
  if(wire[id]){
    A.equal(source,wire[id].source);A.equal(pin(wire[id].proofFile),wire[id].proof);
    decision='synthetic-transport';reason=wire[id].reason+' Real identity and delivery remain separate.';
    facts.push(wire[id].proofFile);
  }
  const evidence=Object.fromEntries(facts.map(f=>[f,pin(f)]));
  if(decision==='historical-only'){
    // Keep the frozen scope proof stable across unrelated transport edits.
    const old=read('pre-wire/scope-'+key);
    A.equal(old.source,source);A.equal(old.criterion,criterion);
    A.equal(pin(dir+'pre-wire/consumer-evidence.json'),old.evidence[dir+'consumer-evidence.json']);
    A.deepEqual(scope.client,read('pre-wire/consumer-evidence').client);

  }
  records[id]={id,source,criterion,category:required.get(id),decision,reason,evidence,anchors:consumers[id].evidence};
  if(decision==='historical-only'){
   const proofFile=dir+'scope-'+key+'.json';
   const observed='Static scope only. '+reason;
   A.equal(read('pre-wire/scope-'+key).observed,observed);
   const staticFacts={...evidence};
   delete staticFacts[dir+'consumer-evidence.json'];
   staticFacts[dir+'pre-wire/consumer-evidence.json']=pin(dir+'pre-wire/consumer-evidence.json');
   fs.writeFileSync(proofFile,JSON.stringify({id,criterion,source,observed,verified:true,execution:false,evidence:staticFacts},null,2)+'\n');
   proposals[id]={criterion,source,reason,proofFile,proof:pin(proofFile),status:'unaffected'};
  }
 }
}
record('android-area-dm','partial','Old dense Square DM and Bell controls retired. Current scene taps and free camera verified. Dense mixed-label collision, unrelated native preference retention and all-center selection need native evidence.','grid ../ui/taps native-lifecycle');
record('android-exploration','partial','No bakery writer. Current crossing and failed commit are covered. Need interrupted pending reaction, identical saved attack roll and exactly one resource debit across a native restart.','grid failed-write client-powers');
record('android-tactics','partial','Original yard has no caller. Verify current consumable rescue, exact HP, withdrawal and update access across native force-stop together.','native-lifecycle client-powers');
record('dm-tactics-storage','partial','Lost acknowledgement, torn generation and conflicting head refusal covered. No current validated translator for old encrypted tactical forks or proof that their pending decisions and next draw survive.','failed-write client-house native-lifecycle');
record('square-recovery','partial','Current atomic retry and cold spell spent exactly once. No authenticated mapping for the old 512-step Square portable backup and pending decision.','failed-write client-powers');
record('android-characters','partial','Current class editor, level choices, cancellation, spell debit and reload verified. Keep native pre-commit interruption and exact old solo victory conversion open.','client-classes client-house client-powers');
record('android-controls','partial','Retire grid joystick demand. Current real two-width steady tap, Stop, continuous crossing and reversal passed. Native free-street stick preference after force-stop is separate.','grid native-lifecycle');
record('android-follow','partial','Current actor switch, two journals and reload covered. Need retained active actor, equipment and timer through native wait and reunion in an authenticated applicable campaign.','client-growth native-lifecycle');
record('overnight-catalog-upgrade','partial','Exact prior journal resume and immutable pre-upgrade pins covered. Requires two approved catalog versions and a derived-list caster with new selection, then rollback validating old prepared spells and original receipt.','failed-write candidate ../code/recovery');
record('player-migration','held-data','Projected player37 and detached field records lack a verified equivalent initial actor build, authoritative events and effect ledger. Require those and a versioned lossless mapping before adoption.','linked ../code/recovery');
record('production-dm-upgrade','partial','Keep old greetings and consent outside the new game. Two-sided transfer and confirmed retry checked. Prior consent invalidation and no replay of interrupted provider input across upgrade need a synthetic receipt.','grid client-house supplement-dm-desktop');
record('production-dm-upgrade29','partial','Two current isolated slots survive. Four prior Area slots, in-flight speech cancellation and held review without authorization require authenticated data-only fixtures. No historic APK execution.','failed-write native-lifecycle supplement-dm-desktop');
record('square-victory-upgrade','held-data','Old winner and reserved draft require an authoritative 0.15 outcome, draw and progression mapping. Current worker does not parse that vault. Preserve both generations.','consumer-evidence failed-write');
record('production-recovery','held-data','No current Area vault writer. Preserve prior, future and encrypted files intact. Current failed write and sibling isolation covered. Historic 3,000 receipt compaction and maximum-length encrypted replay are unproved.','failed-write capacity');
record('production-restore-ui production-restore39','held-data','No portable Area restore in the current client. Owner-selected recovery requires a format-specific, authenticated read path with strict limits, cancellation and intact sibling proof. Creator imports cannot restore progress.','consumer-evidence linked');
record('production-visit-transfer','held-data','No AreaStore.fork reader for 0.24 visit transfers. Require authenticated source and destination journals with identical grant history, geography and actor projection.','linked consumer-evidence');
record('android-area-play android-area production-android-storage31','native','Retain native read-only vault boundary. Current IDB rollback does not exercise Android document refusal, cancelled provider selection or native disk persistence. No legacy writer in active UI.','failed-write unsigned native-lifecycle');
record('android-linked production-android31','native','In-place signed upgrade requires an approved supported previous installation, unchanged app identity and independent slots. Disposable isolated identity cannot attest continuity.','native-lifecycle unsigned');
record('house42-transport','transport','Local staging and interrupted transfer established. Separate ephemeral loopback TLS enrollment, invalid peer and packet tests needed before transport selection. No live server.','candidate ../../5.3/inventory/recovery');
record('zero-updates45','transport','Unsigned payload distribution refused. Still need isolated temporary update receipt protocol, changed bytes and resume checks before any distribution. No live feed.','unsigned');
record('overnight-mystic-release-ui overnight-mystic-release','package','Use current Mystic permissions and phone action proofs on the selected signed payload with matched desktop rules. Diagnostic client cannot prove the selected pair.','warm unsigned');
record('overnight-portraits-stage','package','Verify selected staged portrait assets, byte pins and exclusions without granting photo access. Current fixture proves membership only.','candidate unsigned');
record('production-stage31.py production-release31 overnight-release','package','Cold and warm candidates agree. Prior stage selection removed. Need approved exact package, deployment inventory, paired reader and release checks before selection.','candidate warm');
record('release-audit.py','package','Current unsigned package passed 24 audit negatives. Real signing identity, selected version and payload signatures remain release-only.','unsigned');
record('overnight-release-rules','package','Need exact approved rules and actor catalog on selected phone and desktop. Current diagnostic confirms worker and staged source digests only.','warm candidate');
record('production-catalog25','partial','Frozen 0.25 allowlist cannot cover the shared game. Bind current grant registry to exercised offers, refusals and independent End Turn replay. Registry alone is insufficient.','../ui/registry consumer-evidence');
record('production-dm-visits.py','partial','Retired Post Road build and prospective first-visit page are not current consumers. Keep the need for return-trip continuity and decision receipt checks on authenticated visits.','grid client-house');
record('production-feedback27 production-feedback28 production-feedback29','partial','Retire fixed board payload. Current drop and replay semantics hold. Keep per-result live feedback, reduced-motion parity and no repeated reaction badge after reload for each applicable outcome.','client-powers failed-write ../ui/supplement-combat-projection');
record('production-source-eligibility','partial','No private class import authorized. Existing approved active registry and public class tests do not establish every source conflict and follow-up threshold in the original profile.','client-classes ../ui/registry');
record('world-isolation40.py','package','Exact 0.40 minimap hashes obsolete. Compare current packaged resources and scripts against the approved disclosure boundary and matched release manifest.','candidate unsigned');
record('world-prefix38','historical-only','The comparison fixes the exact 0.38 drawStage body and Square.create plus LockhouseMap. No current client uses that renderer. This historical byte-prefix metric never measured timing. Current geometry and frame continuity have separate controls.','consumer-evidence grid');
record('production-presentation29','historical-only','Exact 0.28 to 0.29 five-of-46 segment diff is specific to that presentation patch. Current client excludes the old Square and tactical UI. Current payload equivalence and journal continuity are separate checks.','consumer-evidence warm failed-write');
A.equal(Object.keys(records).length,required.size);
const counts={};for(const r of Object.values(records))counts[r.decision]=(counts[r.decision]||0)+1;
fs.writeFileSync(dir+'boundary54.json',JSON.stringify({scope:'Coverage and explicit requirements only. No legacy execution or approval.',counts,records},null,2)+'\n');
fs.writeFileSync(dir+'historical54.json',JSON.stringify(proposals,null,2)+'\n');
console.log(counts);
