'use strict';
// Evidence links for retired invocation paths. No test here launches an old APK.
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const base='private/architecture-audit/5.4/inventory/',read=p=>JSON.parse(fs.readFileSync(p)),get=id=>read(base+id+'.json');
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const scope=get('dispositions'),valid={...get('checks'),...get('supplemental')},sup={},risks={};
const native=get('native-lifecycle'),identity=get('native-identity');
assert(native.api===35&&native.isolated&&native.forceStop&&native.offlineSwitch&&native.secondPlay&&native.lostAck&&native.uploads>=3&&native.matchedHeads===2&&!native.providers);
assert(identity.distributionRefused&&!identity.networkPermissions&&!identity.enrolled&&identity.testOnly);
assert.deepEqual(native.inputs,identity.artifacts);
const ids=Object.keys(scope).filter(k=>scope[k].status==='open');
assert.equal(ids.length,54);
const names=Object.fromEntries(ids.map(k=>[k.slice(6).replace(/\.[a-z]+$/,''),k]));
const nativeProof=['native-lifecycle','native-identity'],old=['linked','lab-recover'],house=['../../5.3/ui/full-320/receipt','../../5.3/ui/full-390/receipt'],mine=['capacity','../ui/rooms-320/finish','../ui/rooms-390/finish'];
const pins=files=>Object.fromEntries(files.map(f=>[f,hash(f)]));
function record(items,target,reason,refs=[],future=null){
 const replacement=target&&'tests/'+target+'.cjs',row=valid[replacement];
 if(target)assert(row?.status==='passed'&&hash(row.proofFile)===row.proof&&read(row.proofFile).source===hash(replacement),target);
 const evidence=pins(['game/build.cjs',...refs.map(id=>require('node:path').normalize(base+id+'.json')),...(target?[row.proofFile]:[])]);
 for(const key of items.split(' ')){
  const id=names[key],entry=scope[id];assert(entry&&!risks[id]&&entry.source===hash(id),key);
  const criterion=entry.criterion,status=target?'superseded':'open';
  const fact=risks[id]={id,source:entry.source,criterion,status,reason,evidence,...future?{followup:future}:{}};
  if(!target)continue;
  const proofFile=base+'equivalent-'+key.replaceAll('/','-')+'.json';
  const body={...fact,replacement,verified:true,observed:reason,scope:'Current consumer only. The old invocation was not executed.'};
  fs.writeFileSync(proofFile,JSON.stringify(body,null,2)+'\n');
  sup[id]={status,reason,criterion,replacement,proofFile,proof:hash(proofFile)};
 }
}
function hold(items,reason,refs=[],stage='5.4'){record(items,null,reason,refs,stage)}
record('house41-android house42-lifecycle','snapshot-webview','The old bootstrap, seeded adapter and older command-upload protocol are retired. Current WebView receipt recovery plus the API 35 isolated native force-stop preserved two pending saves, then replayed a lost snapshot acknowledgement and matched both desktop stamps.',nativeProof,'5.5 signed in-place upgrade and updater isolation');
record('house41-play house42-play world75-house-fixture','house42-scenes','Both authorized QA histories are rederived by the fixture itself against the prior reader. Current desktop and worker compare witnessed rooms at both widths. No forced seed or private replay hook ships.',[...house,...nativeProof]);
record('android-area-private','house42-scenes','The private Area selector no longer starts a campaign. Shared House witnesses, paired movement, Mine combat displays and isolated WebView cold restart cover the current campaign boundary without importing the old private payload.',[...house,...mine,...nativeProof]);
record('android-bell mara-delivery','local-first-journey','The old Mara shortcut and Bell encounter controller no longer own movement. Current interrupted traversal, reconnect and checkpoint verification cover arrival and duplicate prevention. Historical Bell files stay untouched.',[...house,...nativeProof],'Preservation only for unauthenticated Bell data');
record('android-transitions','floor-upgrade','Bakery-specific labels are retired. Current paired stair ascent, prior queued approach, discarded-head rejection, cold resume and reciprocal crossing preserve landing identity. The phone-width journey separately verifies the entrance and return.',house);
record('android-grid-017','movement-ownership','The 0.16 board and joystick-driven grid are retired. The current client has one measured movement owner. A phone-width walk, restart and paired return exercise its consumer. Historical pixel drift is not re-certified here.',[...house,...nativeProof],'5.5 supported upgrade path, no old grid stick import');
record('android-quest-only','quest-bundle','The old trial launcher is excluded by the reviewed game assembly. The current bundle checks selected content, the diagnostic app cannot publish, and original archived entries are never silently resumed.',[...nativeProof,'linked'],'5.5 enrolled updater access and original slot isolation');
record('production-source/android-bound31 production-source/android-reader31','house42-scenes','The 0.31 Area commands and historical transfer counts do not select the present game. Current witnessed scene and position projections use verified prior prefixes. Shared paired landings and known links are exercised by the crossing test.',[...house,'proof-floor-upgrade']);
record('production-source/android-returns31','production-desktop43','Old area report and vault decisions no longer grant a destination. Current paired desktop validates the actor, both draft identities, crossed inputs and duplicate replies. The shared reader preserves verified paired return progress.',[...house,'proof-floor-upgrade']);
record('production-dm-verification40','production-dm-projection43','The discontinued advanceBoard writer no longer commits state. Current projection compared 18 legal offers and 14 refusal cases to the tactical engine, replayed exact receipts and validated actor states. The canonical reader additionally rejected three altered histories.',mine);
record('production-dm-capacity40 production-session-capacity40','production-desktop43','Original counter arithmetic and encrypted page receiver were retained. Replaying the shared 236-command checkpoint required a long resume and matched the warm projection in one 3163-byte encrypted page. The former board writer was not invoked.',mine,'5.5 verify release transport bounds, not a maximum-history claim');
record('world75-journey world75-house-worker','local-first-journey','The detached field departure launcher has been removed. Current desktop/worker compare exact authenticated checkpoints, offline motion and recovery across reconnection. Linked-source checks reject stale aliases and preserve both histories.',[...house,...old]);
record('world75-house world75-party','world75-journey-slots','The detached projection no longer creates or controls a party. The current path verifies an exact existing House link, revalidates it at selection and refuses stale or foreign data. The 73 backup check retains both branches.',[...old,'proof-world73-sync'],'No adoption of unverifiable detached progress');
record('autoplay-slots','world75-journey-slots','Old autoplay no longer imports saves. The current linked-slot checks cover revision mismatch, competing branches, corrupt primary, previous copy, marker-only cases and no silent writes. The native diagnostic preserved separate plays.',[...old,...nativeProof]);
record('production-dm-release-history31','loading-checkpoints','The 0.30 and 0.31 HTML pair is outside the current launcher. Authenticated checkpoint loading and corrupted-cache refusal cover replay through current code. The shared desktop also validated the long-resume page.',mine);
record('production-source/android-outcomes31','production-dm-projection43','Five hard-coded 0.31 Area results no longer describe the shared campaign. Current legal and illegal actions, resource costs, cold combat progress and a verified 236-command completion exercise the common rules and reader.',[...house,...mine],'Keep withdrawal and defeat award validation in current combat scope');
hold('android-controls android-follow minimap-recovery37','Current camera and control comparisons do not establish native historical geometry. Old joystick and tab names cannot establish tap, actor selection or recovery behavior.',house,'UI review');
hold('android-area android-area-play production-android-storage31','Native document provider, denied write and import-cancellation guarantees are separate from IndexedDB. The retired vault has no active creation route. Do not grant document writes through a recovery shortcut.',old,'5.5 native storage boundary');
hold('android-area-dm android-exploration android-tactics dm-tactics-storage square-recovery','Current skill, board, queued-save and combat proofs cover shared choices. A killed process during the exact prior reaction or death-save window and a denied private write are not established by the ordinary two-save native test.',[...nativeProof,...mine,'lab-recover'],'combat and recovery review');
hold('android-characters phone-release43','Current creator and advance validation require their own shared UI coverage. A switch in an already committed party cannot prove cancellation before character commit.',nativeProof,'creator review');
hold('android-linked production-android31','In-place update over a supported prior package, unchanged independent slots and permission isolation require an authorized signed upgrade fixture. Retired 0.17 and 0.31 builds are not launch candidates.',nativeProof,'5.5 native upgrade');
hold('house42-transport zero-updates45','Mock snapshot acknowledgements cannot certify the TLS, enrollment or updater path. Reuse independently approved transport evidence or use the signed release checks.',nativeProof,'5.5 transport');
hold('overnight-mystic-release-ui overnight-mystic-release overnight-portraits-stage overnight-release-rules overnight-release production-stage31 release-audit production-release31','Check classes, rules, portrait staging and package boundaries against the eventual approved client and matching worker. The unsigned diagnostic audit covers negative guards only. No legacy deployment directory should be selected.',['unsigned'],'5.5 package and stage');
hold('player-migration production-recovery production-restore-ui production-restore39 production-visit-transfer','Detached historical envelopes and old portable exports lack a verified complete current-reader command prefix. Preserve all bytes and earlier generations. The verified linked House path is narrower than generic import, and current recovery does not certify a 5999-command historical vault.',old,'legacy recovery disposition');
assert.equal(Object.keys(risks).length,54);
for(const [name,value] of Object.entries({relevance:risks,superseded:sup}))fs.writeFileSync(base+name+'.json',JSON.stringify(value,null,2)+'\n');
console.log({reviewed:ids.length,superseded:Object.keys(sup).length,open:ids.length-Object.keys(sup).length});
