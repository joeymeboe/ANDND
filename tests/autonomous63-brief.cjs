'use strict';
const assert=require('node:assert/strict');
const {parse,compare,generatorInput}=require('../campaign/mapmaking/autonomous63/brief.cjs');
const {populate}=require('../campaign/mapmaking/v2/generate/population.cjs');
function notes(...lines){
  return parse([{doc:'s2',page:1,lines:['Floor lower',...lines].map((text,i)=>({text,box:[0,i,100,i+1]}))}]);
}
const sample=notes('Room A: A wooden table. Two cups on the table. Four seats around the table.',
  'Keep the aisle clear. No chest. A pair of guards. A door.', 'Room B: Empty.', 'Room C:');
assert.deepEqual(sample.objects.map(x=>x.kind),['table','cup','cup','chair','chair','chair','chair']);
assert.equal(sample.objects[0].details[0],'wooden');
for(const x of sample.objects.slice(1))assert.equal(x[x.kind==='cup'?'on':'around'],sample.objects[0].id);
assert.deepEqual(sample.occupants.map(x=>x.kind),['guard','guard']);
assert.deepEqual(sample.features.map(x=>x.kind),['door']);
assert.deepEqual(sample.obligations.map(o=>o.type),['object','object','object','clearance','absence','occupant','feature','empty']);
assert.deepEqual(sample.holds,['missing inventory '+sample.regions[2].id]);
assert.equal(sample.evidence[1].line,2);
assert.deepEqual(compare(sample,[...sample.objects.slice(1),{id:'extra'}]),{missing:[sample.objects[0].id],extra:['extra']});
assert.equal(sample.obligations[1].count,2);
assert.match(notes('Room A: A table. A desk. A cup on the table. The cup is on the desk.').holds[0],/contradictory support/);
const disputed=notes('Room A: A red chest and a blue chest. Open the red chest. Open the chest.',
  'Inspect here. Inspect control bell. Animate the rug.');
assert.equal(disputed.actions[0].prop,disputed.objects[0].id);
assert.equal(disputed.actions[1].area,'A');
assert.equal(disputed.actions[2].control,'bell');
assert.equal(disputed.actions.length,3);
assert.equal(disputed.holds.length,2);
assert.equal(disputed.approaches.length,2);
const trial=notes('Room A: A chest. Open the chest.', 'Room B: A rug. Inspect the rug.');
assert.deepEqual(trial.holds,[]);
assert.deepEqual(trial.actions.map(a=>a.prop),trial.objects.map(o=>o.id));
assert.equal(trial.actions[0].rule,'v2/unified/reader.cjs#act');
const region=trial.regions[0],id=region.id;
const room={id,actions:[],contacts:[],samples:[],outline:{basis:'reviewed-mask',width:60,depth:60,
  loops:[[[0,0],[60,0],[60,60],[0,60]]]}};
const result=populate({id},{rooms:{[id]:room}},{room},generatorInput(trial,region));
assert.ok(result.entry,JSON.stringify(result.evidence));
assert.deepEqual(result.entry.packet.file.objects.map(x=>x.id),[trial.objects[0].id]);
assert.deepEqual(result.holds,['population-review']);
console.log('Cited inventory, constraints, refusals, target identity and non-archive population passed.');
