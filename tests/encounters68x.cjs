'use strict';
const assert=require('node:assert/strict');
const {recognize}=require('../campaign/interpretation68/rules.cjs');
const {apply}=require('../campaign/interpretation68/encounters.cjs');
const read=text=>apply(recognize('Room A: Hollow\n'+text));
const proposals=d=>d.candidates.filter(c=>c.encounter).sort((a,b)=>d.spans.findIndex(s=>s.id===a.refs[0])-d.spans.findIndex(s=>s.id===b.refs[0]));
function cite(d,rs){
  return rs.map(r=>d.spans.find(s=>s.id===r.ref).text.slice(r.start,r.end)).join(' ');
}
// 3.1
const exact=read('Two giant wolves lurk.\nThree wounded\nhobgoblins wait.\nTwo goblins each carry three daggers.');
assert.deepEqual(proposals(exact).map(c=>[c.name,c.count,c.encounter.modifier]).sort(),[
  ['goblin',2,''],['hobgoblin',3,'wounded'],['wolf',2,'giant']]);
assert(!exact.candidates.some(c=>c.name==='dagger'));
for(const c of proposals(exact)){
  assert.equal(cite(exact,c.nameRanges),c.name==='wolf'?'wolves':c.name+'s');
  assert.equal(cite(exact,c.countRanges),c.count===3?'Three':'Two');
}
const misleading=read(`A mural depicts two goblins.
A bench seats five guards.
Each crate contains two rats.
Three goblin statues line the hall.
A painting of four wolves hangs here.
Two daggers per chest.
A cage can hold three dragons.`);
assert.equal(proposals(misleading).length,0);
assert(!misleading.candidates.some(c=>c.name==='dagger'||c.type==='creature'));
assert(misleading.facts.filter(f=>f.populationExcluded).length>=7);
const variable=read('1d4 + 1 red goblins attack.\nTwo or three trolls lurk.');
const [rolled,ranged]=proposals(variable);
assert.equal(rolled.encounter.modifier,'red');
assert.equal(cite(variable,rolled.countRanges),'1d4 + 1');
assert.deepEqual(ranged.encounter.quantity,{options:[2,3]});
assert(proposals(variable).every(c=>c.evidenceOnly&&!c.count));
// 3.2
const scene=read(`If the bell rings, two
goblins attack.
Three guards sleep.
Two wolves wait unless disturbed.
Either two orcs or three trolls arrive.
Two guards do not attack.`);
const [attack,sleep,wait,orcs,trolls,negative]=proposals(scene);
assert.equal(attack.encounter.disposition,'hostile');
assert.equal(attack.refs.length,2);
assert.equal(scene.facts.find(f=>f.id===attack.encounter.conditions[0]).text,'If the bell rings');
assert.equal(sleep.encounter.disposition,'passive');
assert.deepEqual(sleep.encounter.conditions,[]);
assert(scene.facts.find(f=>f.id===wait.encounter.conditions[0]).negative);
assert(orcs.encounter.alternatives.length&&trolls.encounter.alternatives.length);
assert.equal(negative.encounter.disposition,'unresolved');
assert(proposals(scene).every(c=>c.evidenceOnly&&scene.issues.some(i=>i.clause===c.clause)));
// 3.3
for(const instruction of ['Encounter: a single goblin.','Encounter: one wharf rat.']){
  const ok=read(instruction),[c]=proposals(ok);
  assert.equal(ok.issues.length,0);
  assert(c.foe&&c.count===1&&!c.evidenceOnly&&c.area==='a'&&c.section===ok.candidates[0].id);
  assert.equal(cite(ok,c.ranges),instruction);
}
const repeated=read('Encounter: one goblin, one goblin.');
assert(repeated.issues.length&&repeated.candidates.filter(c=>c.foe).every(c=>c.evidenceOnly));
const disputed=read('Two goblins.\nTwo goblins.\nA goblin.\nRoom B: Vale\nTwo goblins.');
assert(proposals(disputed).every(c=>c.evidenceOnly));
assert.equal(new Set(disputed.issues.map(i=>i.group)).size,3);
for(const d of [exact,misleading,variable,scene,disputed]){
  for(const f of d.facts)if(f.candidate)assert(d.candidates.some(c=>c.id===f.candidate));
  for(const c of proposals(d))assert.equal(cite(d,c.ranges),d.facts.find(f=>f.id===c.clause).text);
}
console.log('3.1–3.3 passed: encounter identity, exclusions, conditions, scoped review and citations');

// Reopened 3.1. Only explicit participant introductions create suggestions.
const roles=read(`Two orcs guard valuables.
Two dwarf guards stand guard.
Three guards (human guards) watch.
A giant guards the cache.
Two guards and two guards wait.`);
assert.deepEqual(proposals(roles).map(c=>[c.name,c.encounter.modifier]),[
  ['orc',''],['guard','dwarf'],['guard',''],['giant',''],['guard',''],['guard','']]);
const incidental=read(`No trolls are here.
Everyone except a sailor flees.
A tapestry depicts a tall human warrior.
A giant wheel turns.
Two giant bronze bells ring.
A rider stands guard.
Between two and four soldiers arrive.
A trap strikes like a wolf.
The archer aims at two guards.
Rations for five scouts lie in the cart.
The badges of two knights are missing.
A sentinel guards it.`);
assert.deepEqual(proposals(incidental),[]);
assert(!incidental.candidates.some(c=>c.type==='creature'));
for(const row of incidental.facts.filter(f=>f.kind==='clause')){
  assert(incidental.issues.some(q=>q.clause===row.id),row.text);
  assert.equal(cite(incidental,row.ranges),row.text);
}
console.log('Reopened 3.1 passed: subject roles, incidental mentions and original review');

// 3.1 interval correction. Parenthetical numbers are independent evidence.
for(const expression of ['3-7','3–7','3 — 7','three to seven','three or seven']){
  const d=read(expression+' wolves sleep (watch rotation 1-2 or 3).');
  const [c]=proposals(d),f=d.facts.find(x=>x.id===c.fact);
  assert.equal(cite(d,c.countRanges),expression);
  if(!expression.includes(' or '))assert.equal(c.encounter.disposition,'passive');
  assert(c.evidenceOnly&&d.issues.some(i=>i.clause===c.clause));
  assert.equal(f.count,null);
  const discrete=expression.includes(' or ');
  assert.deepEqual(c.encounter.quantity,discrete?{options:[3,7]}:{interval:[3,7]});
  assert.deepEqual(f.countInterval,discrete?undefined:[3,7]);
  assert.deepEqual(f.countOptions,discrete?[3,7]:undefined);
}
console.log('3.1 held intervals and discrete choices passed');
const normal=require('../campaign/interpretation68/index.cjs').interpret('Room A: Dunes\n4-8 wolves sleep (AC 12).');
assert(!normal.loadable&&normal.questions.length);
assert(!normal.placement.labels.some(c=>c.name==='wolf'));
assert.deepEqual(normal.candidates.find(c=>c.encounter).encounter.quantity,{interval:[4,8]});
assert.equal(normal.facts.find(f=>f.name==='wolf').count,null);
