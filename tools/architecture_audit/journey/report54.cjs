'use strict';
// Link the exact materials separately from proof of execution. Never read any release or player record.
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const dir='private/architecture-audit/5.4/inventory/';
const paths=['game/party73-sync.js','game/zero-link44.js','game/session-ui.js','campaign/session-zero44.cjs','campaign/party73-sync.cjs','game/build.cjs','game/legacy-recovery.js','game/house-offline.js','android/src/io/joey/briarwick/ZeroLink.java',
'android/build.sh','android/check-artifact.py','android/release.sh','android/publish.py','campaign/mapmaking/v2/release/manage.cjs',
'tools/architecture_audit/guidance/gate.cjs','campaign/offline/worker.js',
...['release/candidate','release/stage','release/migrate-house','release/unit','sync/phone','sync/engine','runtime/bundle','runtime/entry'].map(x=>'campaign/offline/'+x+'.cjs'),
'campaign/offline/runtime/reader41.json','campaign/offline/runtime/reader53.json',
...['runtime','sync-recovery','campaign-recovery','runtime-pins','runtime-inventory'].map(x=>'tests/offline-'+x+'.cjs'),
...['route','linked','candidate','legacy','migrate','checks','supplement','warm','dispositions','capacity'].map(x=>'tools/architecture_audit/journey/'+x+'54.cjs')];
paths.push(...['native-input54.cjs','native54.sh','emulator54.cjs','lifecycle54.cjs','stance-sync54.cjs','relevance54.cjs'].map(name=>'tools/architecture_audit/journey/'+name),'tests/house41-android.cjs','campaign/offline/sync/desktop.cjs');
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const pins=list=>Object.fromEntries(list.map(p=>[p,sha(p)]));
const reports=['linked','candidate','warm','capacity','checks','supplemental','native-lifecycle','native-identity','relevance','superseded','dispositions','unsigned','runtime','pins-test','coverage-join','lab','lab-recover','checkpoints'].map(x=>dir+x+'.json');
paths.push(...['fixture53','wire-proof54','client-proof54','grid-proof54','failed-write54','residual54','consumers54','preconditions54'].map(x=>'tools/architecture_audit/journey/'+x+'.cjs'),
 ...['current-grid54','current-client54','classes-ui44','production-growth-paired43','production-house-phone43','production-powers-phone43','production-paired-map43','interior-controls','square-steady-ui'].map(x=>'tests/'+x+'.cjs'));
reports.push(...['wire54','pre-wire/consumer-evidence','pre-wire/historical54','pre-wire/scope-world-prefix38','pre-wire/scope-production-presentation29','consumer-evidence','consumer-summary','consumer-map','consumer-groups','preconditions','failed-write','grid','client-review','boundary54','historical54','pre-retry/consumer-groups','pre-retry/candidate','pre-retry/unsigned','pre-retry/warm'].map(x=>dir+x+'.json'));
for(const p of reports)JSON.parse(fs.readFileSync(p));
const candidate=JSON.parse(fs.readFileSync(dir+'candidate.json')),unsigned=JSON.parse(fs.readFileSync(dir+'unsigned.json'));
const check=require('node:assert/strict');
const warm=JSON.parse(fs.readFileSync(dir+'warm.json'));
check.deepEqual(warm.artifacts,candidate.artifacts);
check(warm.cold&&warm.warm&&warm.unsignedMatches&&unsigned.auditNegatives);
check(unsigned.fixtureRefused&&!unsigned.signed&&!unsigned.published&&!candidate.signed&&!candidate.selected);
for(const a of ['ANDND-Play.html','house-worker.js'])check.equal(candidate.artifacts[a],unsigned.assets['assets/'+a]);
for(const row of JSON.parse(fs.readFileSync(dir+'checkpoints.json'))){
 check(/^[a-z]+$/.test(row.label));
 const cp=JSON.parse(fs.readFileSync(dir+row.label+'.json')).data.local;
 check.equal(cp.digest,row.digest);check.equal(cp.revision,row.revision);
}
for(const name of ['grid','client-review','historical54','wire54']){
 for(const [id,row] of Object.entries(JSON.parse(fs.readFileSync(dir+name+'.json')))){
  check.equal(row.source,sha(id));check.equal(row.proof,sha(row.proofFile));
  reports.push(row.proofFile);
 }
}
for(const row of Object.values(JSON.parse(fs.readFileSync(dir+'boundary54.json')).records)){
 check.equal(sha(row.id),row.source);
 for(const [p,digest] of Object.entries(row.evidence))check.equal(sha(p),digest);
}
const failure=JSON.parse(fs.readFileSync(dir+'failed-write.json'));
check.equal(failure.worker,candidate.artifacts['house-worker.js']);
check.equal(failure.test,sha('tools/architecture_audit/journey/failed-write54.cjs'));
const mapped=JSON.parse(fs.readFileSync(dir+'superseded.json'));
check.equal(Object.keys(mapped).length,24);
for(const [id,row] of Object.entries(mapped)){
 check.equal(sha(row.proofFile),row.proof);
 const proof=JSON.parse(fs.readFileSync(row.proofFile));
 check.equal(sha(id),proof.source);
 check.equal(proof.criterion,row.criterion);
 reports.push(row.proofFile);
}
const record={inputs:pins(paths),reports:pins(reports),isolated:'candidate.isolated / disposable staging, no unit activation',
held:['stage inheritance','unit selection','publish','build signing','active service','rollback','enrolled feed'],
legacy:{
 bell:'Dual BellDisk storage is outside the active UI. A checksum and scene data cannot reconstruct a canonical party history. Leave both native generations untouched.',
 area:'AreaDisk andnd.area.v1 area/play/board/draft slots and optional tactical logs are not shared checkpoints. Preserve the original including any encrypted export. The creator document picker is not a migration route.',
 house:'Existing authenticated canonical source via exact local checkpoint only. Never creates or replaces progress.',
 mineSample:'Missing original sheets, creator choices and advancement awards.',
 mineCustom:'May include sheet. No authenticated canonical command prefix, creation rules, encounter replay or verified mapping of projected actions.',
 village:'Original House checkpoint may be verified. Its digest does not authenticate subsequent detached decisions.',
 field:'Historical player37 and open-field.1 compatibility holds remain. Never force unavailable replay.',
 backup:'Explicit peer, storage/run key and branch required. Marker-only recovery supported. No enumeration of lost run IDs.',
 expected:'Archive contains a projected expected state including RNG, inventory, combat and actors. This is not verified command replay. Keep both branches.'
 },
limits:'Pins identify materials at review, not fresh test claims. Refresh affected evidence after subsequent edits.'};
fs.writeFileSync(dir+'review.json',JSON.stringify(record,null,2)+'\n');
console.log(paths.length,reports.length);
