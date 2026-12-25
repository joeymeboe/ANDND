'use strict';
// Evidence join only. Every held item keeps its original criterion.
const fs=require('node:fs'),assert=require('node:assert/strict');
const base='private/architecture-audit/5.4/inventory/',read=p=>JSON.parse(fs.readFileSync(p)),hash=p=>require('node:crypto').createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const criteria=read(base+'../ui/criteria.json'),done=read(base+'checks.json'),scope={},held={};
const ids=Object.keys(criteria).filter(x=>/android|apk|release|slot|recover|storage|sync|restore|migration|worker|install|updat|stage|zero-|desktop|deliver|publish|backup|world75-|local-first-|house4[12]-|loading-checkpoints|movement-ownership|production-visit-transfer|^tests\/production-(dm-capacity|dm-verification|session-capacity)40/.test(x));
for(const id of new Set([...ids,...Object.keys(done)])){
 const row=done[id];
 if(row){
  const proof=read(row.proofFile);
  assert(proof.verified&&proof.id===id&&proof.source===hash(id)&&row.proof===hash(row.proofFile)&&row.criterion===criteria[id].criterion);
  scope[id]=row;continue;
 }
 const label=id.slice(6).replace(/\.[^.]+$/,'');
 let reason,partial=[];
 if(label.startsWith('android-')||label==='house41-android')reason='Requires a disposable signed Android emulator and matching historical client. Unsigned compile cannot prove installed lifecycle or upgrade.';
 else if(label.startsWith('production-source/android-')||label.startsWith('production-android'))reason='Historical AreaPlay/AreaStore, device and source inputs. No execution of retired owners, staging registers, referee input or device fixtures. Require an approved equivalent native source case.';
 else if(label==='house42-transport')reason='Requires TLS loopback listener and test certificate outside the approved diagnostic scope.';
 else if(label==='house42-lifecycle')reason='Requires an installed disposable Android app and emulator state. A browser lifecycle is not equivalent.';
 else if(label==='house42-scenes')reason='Approved archived QA comparison pending on current desktop and worker.';
 else if(label.startsWith('house4')||label==='local-first-journey')reason='References the inherited release98a campaign or its route generator. No archived executable imported.';
 else if(label==='production-visit-transfer')reason='Pinned historical package and private source required. Protected inputs not accessed.';
 else if(label==='autoplay-slots')reason='Twelve legacy storage slots, board, switch receipts and owner handoff lack a verified current state mapping. SQLite interruption and two-copy export do not prove AreaStore replay.';
 else if(label==='production-dm-capacity40')reason='Retired AreaPlay story tape. Counter probes alone cannot establish the original 5998–6000 transition.';
 else if(label==='production-session-capacity40')reason='Retired mixed story and board adapter. Shared continuation and size checks are independent from historical tactical capacity.';
 else if(label==='production-dm-verification40')reason='Removed Square/AreaStore verifier. Current state corruption probes do not reproduce the original board receipt trace.';
 else if(label.startsWith('world75-'))reason='Prior projected House departure is retired. Authorized linked source and current paired journey proof only. No old client import or inferred detached slot replay.';
 else if(label.startsWith('overnight-'))reason='Historical project copy, patch, pinned prior player or release import required. Use immutable inputs only. No restored runtime permitted.';
 else if(label==='phone-release43')reason='Legacy folder started and mutated a new game. Current authenticated folder permits existing resumes only. Retain original negative and encrypted transport checks separately.';
 else if(label==='release-audit'||label==='production-stage31'||label.includes('release'))reason='Pinned historical APK or approved signed release required. Current unsigned fixture barred from distribution.';
 else if(label==='zero-updates45')reason='Synthetic TLS updater listener and generated key outside no-key, no-service scope. No real channel probes.';
 else if(label==='player-migration'||label==='mara-delivery')reason='Retired Bell/Explore actor projection and slot writer. Need equivalent authenticated history, not a fresh character.';
 else reason='Historical area or tactical save reader and prior state fixtures required. No inferred equivalent for the removed writer.';
 if(/capacity40|verification40/.test(id)&&fs.existsSync(base+'capacity.json'))partial.push(base+'capacity.json');
 if(/autoplay-slots|storage|world75/.test(id))partial.push(base+'linked.json',base+'checks.json');
 if(/android|release/.test(id))partial.push(base+'unsigned.json');
 const line={criterion:criteria[id].criterion,status:'open',reason,partial,source:hash(id)};
 held[id]=line;scope[id]=line;
}
fs.writeFileSync(base+'dispositions.json',JSON.stringify(scope,null,2)+'\n');
console.log({scope:Object.keys(scope).length,passed:Object.keys(done).length,open:Object.keys(held).length});
