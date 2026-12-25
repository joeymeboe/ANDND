'use strict';
// Derived review only. No build, delivery, evidence issuance or test execution.
const A=require('assert/strict'),fs=require('fs'),{hash}=require('./policy.cjs');
for(const step of ['scope54','registry54'])require('./'+step+'.cjs');
const dir='private/architecture-audit/5.4/',pins={},pin=file=>pins[file]=hash(fs.readFileSync(file));
function read(file){const p=dir+file+'.json';pin(p);return JSON.parse(fs.readFileSync(p))}
const registry=read('ui/registry'),map=read('inventory/consumer-map'),prior=read('inventory/consumer-summary'),tests=registry.tests;
const status={},byKind={},groups={},index={},holds={},counts={},before=prior.counts;
for(const [result,paths] of Object.entries(tests)){
 counts[result]=paths.length;
 for(const id of paths){A(!status[id]);status[id]=result}
}
A.equal(Object.keys(status).length,596);A.equal(map&&Object.keys(map).length,596);
const audits=['code/repairs','code/extension','code/village','code/edges','code/equivalence','code/recovery','code/inactive','code/riders','code/cards','code/coordinator-review','inventory/review','inventory/unsigned','inventory/candidate','inventory/checkpoints','inventory/native-lifecycle','inventory/native-identity','inventory/capacity','inventory/coordinator-review','inventory/client-review','inventory/grid','ui/startup-320/view','ui/startup-390/view','ui/backup-320/proof','ui/triggers','ui/hand','ui/subjects','ui/injuries','ui/taps','ui/controls','ui/rooms-320/arcane-recovery','ui/rooms-320/natural-recovery'];
audits.push('code/driver70','code/phone/probe','code/active-index','code/pack54-verified','code/factory54-verified','inventory/warm','inventory/pre-wire/consumer-summary','inventory/coordinator-historical','code/coordinator-affinity','ui/coordinator-applicability','ui/factory-post','ui/factory-review-v3','ui/author','ui/play70-mine/coverage','ui/consumer-impact');
for(const k of audits)read(k);
for(const [k,h] of Object.entries(registry.inputs)){A.equal(pin(k.includes('/')?dir+k+'.json':'campaign/'+k+'.cjs'),h,k)}
const post=read('ui/factory-post');
for(const [k,h] of Object.entries(post.pins))A.equal(pin(k),h,k);
const restart=read('code/phone/probe');A(restart.verified&&restart.restarted&&restart.pending.pending&&restart.paid.ac===15&&restart.paid.slots[0]===1&&restart.cancelled.slots[0]===2);
for(const [name,h] of Object.entries(restart.images))A.equal(pin(dir+'code/phone/'+name+'.png'),h);
const active=read('code/active'),boundary=read('inventory/boundary54').records;
const diagnostic=['candidate','warm','unsigned','diagnostic'];
for(const k of diagnostic)read('inventory/pending/'+k);
const current=read('inventory/pending/diagnostic');A.equal(current.artifacts['ANDND-Play.html'],restart.client);A.equal(current.artifacts['house-worker.js'],restart.worker);for(const [key,h] of Object.entries(current.records))A.equal(pins[dir+'inventory/pending/'+key],h,key);A(Object.values(current.synthetic).every(x=>x===true));

for(const k of ['inventory','code','ui'])pin('evidence/production/architecture-audit/5.4/'+k+'/receipt.md');
for(const k of ['arcane','natural']){
 const name='ui/rooms-320/'+k+'-recovery';
 A.equal(read(name).sha256,pin(dir+name+'.png'));
}
const accepted={...read('ui/applicability'),...read('inventory/historical54'),...read('code/affinity')};
const replacements=read('ui/replacements'),main=read('ui/check-status'),side=read('ui/additional');
const plan=fs.readFileSync('design/production/architecture-audit.md','utf8').split('### 5.4 ·')[1].split('### 5.5 ·')[0];A(plan.includes('repairs.json'));
const rows={
 route:['Movement, visibility, recovery, focus and cancellation','room-passages seamless-spatial square-steady-ui interior-controls follow-camera','The shared grid and traversal authority remain active. Old Square tower pixels, navigation fixtures and focus semantics do not verify the present HUD.'],
 cargo:['Campaign and content identity, recovery and storage','offline-pack-install offline-pack-worker offline-sync-worker world73-sync','Retained content verification and resume are relevant. No permission to load or revive the retired content-play controller. Earlier static packages are not authority for current saves.'],
 party:['Roster, loadout and class behavior','production-party-matrix43 production-loadout43 production-casting43 production-combat43','Creator and party checks apply to current histories. Detached old ownership, projections and unsupported migrations cannot substitute for command history.'],
 history:['History order, consent, time and interruption','dm-desktop production-dm-projection43 production-dm-skills41 local-first-journey','Keep consent and integrity checks. Historic autoplay, action log writers, original gestures and scenario-specific witness sequences lack a current replay proof.'],
 spell:['Spell authorization, stale state and cost','spell-inventory-audit spell-targets overnight-tactical-focus','Keep target, range and resource checks in the shared owner. Named old scene, carrier and actor proofs remain distinct.'],
 combat:['Battle, saves and reaction rules','combat tactics-map seamless-spatial overnight-tactical-focus','Separate quest or Square entry is retired. Comparable rule checks do not establish old standalone UI or legacy journal equivalence.'],
 author:['Data admission, compilation and provenance','quest-bundle expedition-source65','Authoring and data checks retain their original scope. Runtime owner evidence cannot certify independent source or layout obligations.'],
 authored:['Campaign-specific behavior and content','world73-sync production-house-phone43 room-passages','Campaign behavior must use the shared engine. Prior scene controls, alternate writers and independently rendered pilots are excluded.'],
 archive:['Historical bytes and old deployment','offline-runtime-pins snapshot-webview','No prior APK, desktop pairing, deployment, keys or storage are accessed. Earlier release assertions cannot become evidence for this revision.']
};
for(const [k,[intent,list,limit]] of Object.entries(rows)){
 const compare=list.split(' ').map(name=>'tests/'+name+'.cjs');for(const id of compare)A.equal(status[id],'passed',id);
 groups[k]={intent,compare,limit,authority:'review leads only'};
}
function family(id,kind){
 const name=id.slice(6).replace(/\.[^.]+$/,'');
 if(/^(production-roster|ship63|world73-accept|source_review)$/.test(name))return 'archive';
 if(/overnight-packs|campaign-loader|pack-adventure|compat/.test(name))return 'cargo';
 if(/spell|magic|rule[s]?-browser/.test(name))return 'spell';
 if(/classes|party|pugilist|cards|creator|roster/.test(name))return 'party';
 if(/square|access|controls|touch|camera|map-|minimap|math|spatial|crossing|route|passages|placement|panel/.test(name))return 'route';
 if(/board|combat|tactics|wolf|trials|bell/.test(name))return 'combat';
 if(/dm-|autoplay|witness|intro|consequence|bridge|journey|session|outcome|handoff|clock|actor|ledger|paired/.test(name))return 'history';
 if(kind==='content-review'||/63|64|compiler|rules67/.test(name))return 'author';
 return 'authored';
}
for(const [id,r] of Object.entries(map)){
 const result=status[id];A(result);
 const b=accepted[id]||main.claims[id]||side[id],covered=result==='reviewed unaffected'||result==='passed'||result==='reviewed equivalent';
 const row={result,priorKind:r.kind,current:hash(fs.readFileSync(id)),criterion:(main.checks[id]||side[id]).criterion};
 if(covered){A(b?.proofFile);row.proof=b.proofFile;A.equal(pin(row.proof),b.proof);if(b.replacement)row.replacement=b.replacement}
 else{
   byKind[r.kind]=(byKind[r.kind]||0)+1;
   const e=r.evidence||{};row.owner=e.impact?.[1]||e.authoring?.[1]||e.common?.[1]||null;
   row.selector=e.missing||e.excluded||e.legacyHit||e.selector||e.dynamic||null;
   row.changed=row.current!==r.source;
   if(['mixed','uncertain','content-review'].includes(r.kind)){
     row.review=family(id,r.kind);
     row.reason=replacements[id]?.outstanding||groups[row.review].limit;
     if(replacements[id])row.replacementScope=replacements[id].scope;
     (holds[row.review]??=[]).push(id);
   }
 }
 if(active[id])row.activeReview={reason:active[id].reason,scope:active[id].disposition,owner:active[id].owner};
 if(boundary[id])row.boundaryReview={reason:boundary[id].reason,scope:boundary[id].decision};
 index[id]=row;
}
const delta={};
for(const k of Object.keys(before))delta[k]={before:before[k],outstanding:byKind[k]||0};
for(const part of ['code/active','inventory/consumer-evidence','inventory/relevance'])if(fs.existsSync(dir+part+'.json'))read(part);
const limits=[
 'Historical trials, APK selection, explicit native upgrade and real-reader migration are not implied by synthetic fixtures.',
 'No inferred reconstruction of prior turn history. Preserve authentic local saves and backups when a link cannot be verified.',
 'Bindings sampled in controlled conditions do not establish campaign reachability of every possible state or grant.',
 'Prior mixed, uncertain and content references require independent applicability decisions before any change to promotion requirements.',
 'No exact signed candidate, distribution, provider or live service action in this scope.'
];
const review={
 baseline:read('inventory/pre-wire/consumer-summary').counts,
 selectorDisposition:'Prior impact kind is a grouping aid. The reviewed result and current digest govern. A prior scope label never converts a hold to a pass.',
 diagnostics:diagnostic,applied:post.journals,
 playerRisks:['Fourteen held sampled grant records. Some represent ritual variants or profile constraints.','Detached history and missing link identities cannot be silently adopted.','Native update, device-specific gestures and real migration remain distinct from isolated diagnostics.'],
 historical:['Original trial and versioned replay comparisons need unavailable owners or restricted fixtures. Preserve stored data and do not reintroduce retired authority.'],
 unproved:['Outstanding reference groups require explicit applicability or scoped proof. No exhaustive class or campaign coverage.','Generic generated content still requires binding and validation before gameplay.'],
 promotion:['Separate review required for consumer dispositions, packaged bytes, identity, current candidate and previous reader. No promotion or handoff clearance.']
};
const report={review,task:'5.4',decision:'pending independent review',plan:hash(plan),counts,delta,groups,holds,grants:{unique:registry.total,confirmed:registry.measured,ownerOnly:registry.ownerOnly,heldAtSample:registry.held,limits:'Uncanny Dodge is held in the sampled Assassin profile. Mastermind has an independent reaction path. Natural Recovery is supplemental to the distinct original grant set.'},limits,index,pins};
fs.writeFileSync(dir+'repairs.json',JSON.stringify(report,null,1));console.log(counts,byKind);
