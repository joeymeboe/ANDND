'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const root='private/architecture-audit/',dir=root+'5.4/code/';
const read=file=>JSON.parse(fs.readFileSync(file));
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const file=id=>dir+id+'.json',report=read(file('repairs')),refs={};
function join(path){refs[path]=hash(path);return read(path)}
const v=join(file('village')),prints=join(file('prints')),edges=join(file('edges')),extension=join(file('extension'));
assert.equal(report.base,hash(root+'5.1/contracts.json'));
assert.equal(report.amendment,hash(root+'4/removal-amendment.json'));
assert.equal(report.requirements,hash(file('bell-requirements')));
assert.equal(report.checks,read(file('bell-requirements')).union);
assert.equal(report.source,hash('campaign/shared-world/mine-data.json'));
assert.equal(report.controls.length,5);
assert.equal(report.checkpoints.length,12);
for(const {head,id,revision} of report.checkpoints){
 const {data}=join(root+'5.4/inventory/'+id+'.json');
 assert.equal(data.local.snapshot.head,head);assert.equal(data.local.revision,revision);
}
const world=require('../../../campaign/shared-world/data.cjs').load(),p=world.pack;
const members=(a,b)=>assert.deepEqual(new Set(a.map(x=>x.id)),new Set(b));
members(p.areas,v.visited);members(p.links,v.moves);
const actions=[...p.events,...p.npcs,...p.encounters,p.objective];
members(actions,v.subjects.concat(prints.entries.map(t=>t.id)));
assert.deepEqual(v.absent,['prints']);assert(prints.entries.some(e=>e.id==='prints'));
assert.equal(edges.tables.potions.length,12);assert.equal(edges.tables.jewels.length,10);
assert.equal(edges.live.length,7);
assert(extension.extraRejected&&extension.returned&&extension.resumed&&extension.paid===1&&extension.revision!==world.revision);
report.status='runtime evidence joined for independent review';
report.world={revision:world.revision,areas:v.visited.length,directions:v.moves.length,subjects:actions.length,
 finalRevision:v.entries.at(-1).revision,alternateSeed:prints.seed,scope:'Separate branches for exclusive outcomes; one independent check success.'};
assert.equal(extension.registered.length,2);
for(const row of [extension,world])assert(extension.registered.some(x=>x.revision===row.revision&&x.id===(row.id||'pool-road-preview')));
assert(extension.wrongRevisionRefused&&extension.rebindRefused&&extension.copyIsolated);
const inactive=join(file('inactive')),reach=join(file('spell-reach'));
assert(!inactive.missing.length&&inactive.results.length===20);
for(const width of [320,390])for(const id of Object.keys(reach.classification))
 assert(inactive.results.some(x=>x.width===width&&x.id===id));
report.inactive={classification:reach.classification,prior:reach.priorCount,current:reach.currentCount,wire:inactive.results.length};
report.extension=extension;report.checkpointMatches=12;report.edges=edges;
report.holds=['UI, compatibility and transport require separate acceptance. Legacy unprovable actors remain in recovery.',
 'The controlled host registry admitted the variation in isolation. No unsigned installation tested.',
 'Table dispatch uses controlled dice on isolated snapshots. The Ice probe supplies a test strike callback.'];
const assigned=join(file('checks')),criteria=join(root+'5.4/ui/criteria.json');
assert.equal(Object.keys(assigned).length,25);
for(const [id,row] of Object.entries(assigned)){
 assert.equal(criteria[id].criterion,row.criterion);
 assert.equal(row.source,hash(id),id);
 assert.equal(row.proof,hash(row.proofFile));
 const proof=join(row.proofFile);
 assert(proof.id===id&&proof.verified&&proof.observed&&hash(proof.runner)===proof.runnerHash);
 assert.equal(proof.stdout,hash(row.proofFile+'.stdout'));
 assert.equal(proof.stderr,hash(row.proofFile+'.stderr'));
 assert(row.status==='passed'||row.status==='superseded'&&assigned[row.replacement].status==='passed');
}
const activation=join(file('activation')),riders=join(file('riders')),cards=join(file('cards'));
const techniques=['monk','pugilist'].map(id=>join(file('technique-'+id)));
assert(techniques.every(x=>!x.errors.length));
assert.equal(activation.length,15);
assert(activation.filter(r=>r.activation?.restored&&r.activation.staleRefused).length===3);
assert.deepEqual(riders.map(x=>x.n),[1,3]);assert(riders.every(x=>x.restored&&x.after!==x.plain));
assert(cards.length>=5&&cards.every(x=>x.restored&&x.stale));
const stance=dir+'stance.log';refs[stance]=hash(stance);
assert(fs.readFileSync(stance,'utf8').includes('Authenticated prior and current commands'));
report.runtimeChecks={passed:Object.values(assigned).filter(r=>r.status==='passed').length,
 superseded:Object.keys(assigned).filter(id=>assigned[id].status==='superseded'),
 seatOpenings:activation.length,castsAndChanges:activation.reduce((n,r)=>n+r.casts.length,0),
 trained:[...techniques.flatMap(x=>x.runs.map(r=>r.id))],riders:riders.map(x=>x.option),cardCasts:cards.map(x=>x.id),
 note:'Observed legal decisions and available equivalents. Differing geometry and inactive modes are not evidence of parity or loss without their prerequisites.'};
for(const f of ['campaign/shared-world/data.cjs','game/house-choices43.js','campaign/session-desktop40.cjs','tools/architecture_audit/code/spell-reach54.py','campaign/dm-house43.cjs','campaign/dm-house-battle43.cjs','campaign/field-casting.cjs','campaign/encounter-turns.cjs',
  'campaign/session-images43.cjs','campaign/mystic10/powers-room.cjs','campaign/shared-world/index.cjs','campaign/shared-world/mine.cjs',
  'game/creator-combat43.js','game/creator-casting43.js','game/tactics.js','tests/class-board54.cjs','tests/encounter-turns.cjs',
  'evidence/production/architecture-audit/5.4/code/r3-lineage.json'])refs[f]=hash(f);
const held=join(file('held')),recovery=join(file('recovery'));
assert.equal(Object.keys(held.status).length,15);
for(const [id,pin]of Object.entries(held.proof))assert.equal(hash(id),pin,id);
assert.equal(recovery.rows.length,2);
assert(recovery.rows.every(x=>x.remaining===0&&x.staleRefused&&x.after[2]===2));
report.recovery={prior:recovery.prior,restored:recovery.head,uses:recovery.rows};
const active=join(file('active')),index=join(file('active-index'));
assert.equal(Object.keys(active).length,82);
for(const [source,pin]of Object.entries(index.inputs))assert.equal(hash(source),pin,source);
for(const [source,pin]of Object.entries(index.proofs))assert.equal(hash(root+'5.4/'+source+'.json'),pin,source);
for(const group of ['incremental','affinity'])for(const [id,value]of Object.entries(join(file(group)))){
 assert.equal(hash(id),value.source,id);assert.equal(hash(value.proofFile),value.proof,id);
}
report.active={counts:index.counts,scope:index.scope};
for(const path of ['campaign/session-rest43.cjs','tools/architecture_audit/code/held54.py','tools/architecture_audit/code/active-probes54.py','tools/architecture_audit/code/active54.py'])refs[path]=hash(path);
const phone=join(file('phone/probe')),pilot=join(file('driver70'));
assert(phone.verified&&phone.restarted&&phone.draft&&phone.width===320&&phone.pending.pending);
assert.deepEqual(phone.start.slots,phone.cancelled.slots);
assert.equal(phone.start.slots[0]-phone.paid.slots[0],1);assert.equal(phone.paid.ac,15);
assert.equal(phone.source,hash('tools/architecture_audit/code/spell-phone54.cjs'));
for(const [name,sha] of Object.entries(phone.images)){
 const img=dir+'phone/'+name+'.png';assert.equal(hash(img),sha);refs[img]=sha;
}
assert.equal(pilot.source,hash('campaign/playtesting70/registered.cjs'));
assert.equal(pilot.steps+1,pilot.checkpoints);
assert.equal(pilot.refusals.length,4);
report.phone={client:phone.client,worker:phone.worker,scope:'Inspected 320 Mage Armor only. Draft, two reloads with pending and paid stamps, cancellation and AC. No entire prior phone suite claim.'};
report.registered={steps:pilot.steps,checkpoints:pilot.checkpoints,scope:pilot.scope};
report.retired={};
for(const name of ['pack54','factory54']){
 const audit=join(file(name+'-verified'));
 assert.equal(hash(root+'4.1/application-'+audit.manifest+'.jsonl'),audit.journal);
 for(const [path,row]of Object.entries(audit.reviewed))assert.equal(hash(path),row.after,path);
 report.retired[name]={manifest:audit.manifest,journal:audit.journal,paths:Object.keys(audit.reviewed).length};
}
report.changes={beforePending:hash(file('before-pending/repairs')),beforeRecovery:hash(file('before-recovery/repairs')),
 scope:'Earlier passes retain their observed inputs. Updated pins document source identity and static retirement review, not fresh execution of unchanged campaigns or release artifacts.'};
for(const path of ['campaign/room-house43.cjs','campaign/playtesting70/registered.cjs','tools/architecture_audit/code/verify-retire54.py'])refs[path]=hash(path);
report.refs=refs;
for(const f of ['driver70','spell-phone54','recovery54','world-join54','inactive54','author54','journey54','route54','mine-proof54','edges54','extension54','village54','reconcile54','checks54','coverage54','stance54','riders54','equivalence54','cards54']){
 const path='tools/architecture_audit/code/'+f+'.cjs';refs[path]=hash(path);
}
fs.writeFileSync(file('repairs'),JSON.stringify(report,null,1)+'\n');
console.log(hash(file('repairs')),report.world);
