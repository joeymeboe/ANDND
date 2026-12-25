'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {interpret}=require('../campaign/interpretation68/index.cjs');
const event='You search the deck with a DC 12 Wisdom check. On a success, you find four rounds of ammunition. On failure, nothing happens.';
const ambush='If the bell rings, two goblins attack.';
const source=['Room A: Dock','Roll d2','1. '+ambush,'2. '+event,'Room B: Hill',ambush].join('\n');
const d=interpret(source);
const table=d.candidates.find(c=>c.kind==='table');
assert.deepEqual(table.faces,[1,2]);
assert.deepEqual(d.spans.filter(s=>s.schema===table.id).map(s=>s.raw),[2,3,4]);
assert.deepEqual(d.faults.filter(q=>q.reason==='Review possible row effect').map(q=>q.reproduction),[[3],[4]]);
assert(!d.candidates.some(c=>c.kind==='action'||c.foe));
const encounters=d.candidates.filter(c=>c.encounter);
assert.equal(encounters.length,1);
const [c]=encounters;
assert(c.area==='b'&&c.evidenceOnly&&c.encounter.conditions.length===1);
assert.deepEqual(c.refs,[d.spans[5].id]);
assert.deepEqual(d.facts.filter(f=>f.kind==='event').map(f=>f.refs),[c.refs]);
assert(d.dispositions[5].holds.length);
const list='Room A: Hill\nInstructions:\n1. Choose\n2. Lose 3 hp\nRoom B: Place\nEncounter: one wharf rat.';
const held=interpret(list);
assert.deepEqual(held.faults.map(q=>q.reproduction),[[2,3,4],[4]]);
assert.deepEqual(held.candidates.filter(c=>c.kind==='area').map(c=>c.key),['a','b']);
assert(held.candidates.some(c=>c.foe&&c.area==='b'&&c.encounter));
for(const [input,result] of [[source,d],[list,held]]){
  const review={revision:result.revision,approve:true,answers:Object.fromEntries(result.questions.map(q=>[q.id,'unresolved']))};
  const deferred=interpret(input,{review,sheet:null});
  assert(!deferred.stale&&!deferred.pack&&!deferred.loadable);
  assert(deferred.faults.every(f=>f.status==='deferred'));
  assert(!deferred.facts.some(f=>f.executable));
}
const shore=fs.readFileSync(__dirname+'/interpretation68/shore.txt','utf8');
const sheet=require('./interpretation68/sheet.json');
const before=interpret(shore,{sheet});
assert.deepEqual(before.questions.map(q=>q.id),['approval']);
assert(!before.pack&&!before.facts.some(f=>f.executable));
const review={revision:before.revision,approve:true};
const approved=interpret(shore,{sheet,review});
assert(approved.pack&&approved.loadable);
assert.equal(approved.pack.revision,'a134bb5bf372d537cd0a05a79b269f7c5f37623771071e1ccb17b6b053e44524');
for(const stale of [interpret(shore+'\n',{sheet,review}),interpret(shore,{sheet:{...sheet,title:'Another shore'},review})]){
  assert(stale.stale&&!stale.pack&&!stale.loadable);
}
if(process.argv.includes('--ledger'))process.stdout.write(JSON.stringify(held));
else console.log('Combined reader, overlaps, schema, holds, unchanged shore pack and stale approvals passed',d.rules);
