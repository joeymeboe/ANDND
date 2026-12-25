'use strict';
// Offline attestation of the exact phone journeys, never an approval.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {hash}=require('./policy.cjs');
const dir='private/architecture-audit/5.3/ui/';
const screens=['prior','portico','lit','arrival','inside','powers','spent','outside','camp','combat','combat-power','victory','return','relit','saved','resume'];
function audit(width){
 const base=dir+'proof-'+width+'/',bytes=fs.readFileSync(base+'receipt.json'),r=JSON.parse(bytes);
 assert.equal(r.width,width);assert(r.complete);assert.deepEqual(r.errors,[]);
 for(const stats of [r.beforeReload,r.stats]){
   assert.equal(stats.canvases,1);assert.equal(stats.removals,0);assert.deepEqual(stats.bad,[]);
 }
 assert.equal(r.appearance.length,1);const looks=JSON.parse(r.appearance[0]);
 assert.equal(looks.ally.pick,'warrior');assert.equal(looks.hero.pick,'wizard');
 const seen=Object.fromEntries(r.screens.map(s=>[s.name,s]));
 assert.deepEqual(Object.keys(seen),screens);
 for(const s of r.screens){
   const png=fs.readFileSync(base+s.name+'.png');assert.equal(hash(png),s.hash);
   assert.equal(png.readUInt32BE(16),width);assert.equal(png.readUInt32BE(20),width===320?700:844);
   if(!s.units)assert.equal(s.hud,true,s.name);
 }
 for(const id of ['portico','return'])assert.equal(seen[id].dark,true);
 for(const id of ['lit','arrival','inside','outside','combat','victory','saved','resume']){
   assert.equal(seen[id].positions.length,2,id);
   assert.notDeepEqual(...seen[id].positions);
 }
 const psi=id=>seen[id].caps.find(c=>c.id==='psi').left;
 assert.deepEqual(['prior','spent','outside','combat-power','saved','resume'].map(psi),[4,3,3,1,1,1]);
 assert(r.events.some(e=>e.action.startsWith('Fisticuffs ·')));
 assert.equal(seen.camp.frame,seen.combat.frame);assert.equal(seen.combat.frame,seen.victory.frame);
 assert.deepEqual(seen.combat.positions,seen.victory.positions);
 assert.equal(new Set(seen.combat.units.map(x=>x.at.join())).size,3);
 assert.equal(seen.combat.units.filter(x=>x.side==='enemy').length,1);
 for(const field of ['positions','place','rev','actor','caps','frame'])assert.deepEqual(seen.saved[field],seen.resume[field]);
 assert.equal(seen.saved.place,'Portico');assert.equal(seen.saved.actor,'hero');
 assert.equal(r.events[0].rev,0);
 for(let i=1;i<r.events.length;i++)assert.equal(r.events[i-1].next,r.events[i].rev);
 assert.equal(r.events.at(-1).next,seen.saved.rev);
 return {width,html:r.html,worker:r.worker,prior:r.prior,receipt:hash(bytes),screens:r.screens,
   commands:r.events.length,revision:seen.saved.rev,canvases:r.beforeReload.canvases,removals:r.beforeReload.removals,
   workerWalks:r.beforeReload.ops.filter(x=>x[0]==='walk').length};
}
const journeys=[320,390].map(audit);
for(const k of ['html','worker','prior','revision'])assert.equal(journeys[0][k],journeys[1][k]);
const report={journeys,runner:hash(fs.readFileSync('tools/architecture_audit/guidance/route53.cjs')),scope:'Only proof-320 and proof-390 receipt-listed images. Exclude exploratory, superseded and blocked runs. Separate normal-speed timing evidence from code76. Synthetic client, offline. Requires independent inspection.'};
fs.writeFileSync(dir+'example.json',JSON.stringify(report,null,1));
console.log(journeys.map(({width,revision,commands,workerWalks})=>({width,revision,commands,workerWalks})));
