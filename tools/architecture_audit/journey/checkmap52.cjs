'use strict';
// Validate the mapper against the actual policy shapes without issuing proof.
const fs=require('node:fs'),assert=require('node:assert/strict'),hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const gate=require('../guidance/gate.cjs'),c=gate.contracts(),full=gate.full(c);
const root='private/architecture-audit/5.2/inventory/';
const files={};
function load(name){
 const file=name+'.json',bytes=fs.readFileSync(root+file);
 files[file]=hash(bytes);return JSON.parse(bytes);
}
const m=load('check-map'),b=load('binding-candidates'),e=load('execution'),cohorts=load('cohorts');
const ids=Object.keys(full.checks).sort(),same=(xs,ys)=>assert.deepEqual(xs.slice().sort(),ys.slice().sort());
same(ids,Object.keys(m.checks));same(ids,Object.values(e.queue).map(x=>x.path));
same(ids,Object.values(cohorts.groups).flatMap(r=>r.members));
for(const id of ids){
 const r=m.checks[id];
 assert.equal(r.criterion,full.checks[id]);assert.equal(r.status,'open');assert(!r.proof);
 assert.equal(e.queue[r.work].path,id);assert.equal(e.queue[r.work].execute,false);
 assert.equal(e.queue[r.work].source,hash(fs.readFileSync(id)));
 assert(r.blockers.length);
}
for(const [key,row] of Object.entries(b.effects)){
 assert.equal(row.criterion,full.journeys[key]);
 assert.equal(row.status,'open');
}
same(Object.keys(b.effects),Object.keys(full.journeys));
same(Object.keys(full.entitlements),Object.values(b.identities).flatMap(r=>r.keys));
for(const r of Object.values(b.identities))for(const key of r.keys)assert.equal(full.entitlements[key],r.authority);
for(const [name,pin] of Object.entries(b.sources))assert.equal(hash(fs.readFileSync('private/architecture-audit/'+name)),pin);
const results={files,checks:ids.length,policyCriteria:true,rows:b.coverage.policyRows,cohorts:cohorts.shared,approval:false};
fs.writeFileSync(root+'mapping-proof.json',JSON.stringify(results,null,2)+'\n');
console.log(results);
