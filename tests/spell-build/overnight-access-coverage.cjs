'use strict';
// Reuse source receipts instead of replaying individual casts. No campaign
// host, journal, compiled registry or grant authorizer is opened here.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {resolve}=require('node:path');
const pins={};
function read(rel,pin){
  const data=readFileSync(resolve(__dirname,'../..',rel));
  pins[rel]=createHash('sha256').update(data).digest('hex');
  if(pin)assert.equal(pins[rel],pin);
  return JSON.parse(data);
}
const root='evidence/production/spells/';
const access=read(root+'engine-v3/access-v3.json');
const world=read(root+'overnight/world/coverage.json');
const field=read(root+'overnight/quotes/report.json');
const groups=read(root+'overnight/area/coverage.json');
const source=read('campaign/dm-spell-sources.json',access.pins.book);
const earned=read(root+'1.6/r6/earned.json',access.pins['1.6/r6/earned']);
assert.equal(access.edition,world.edition);
assert.equal(earned.edition,world.edition);
assert.equal(earned.revision,access.pins.grants);
const policies=new Map([
  ...world.existing.map(id=>[id,'existing']),
  ...Object.entries(world.measured).map(([id,x])=>[id,x.subject]),
  ...Object.entries(world.focused).map(([id,x])=>[id,x.subject]),
  [world.point.id,world.point.subject]
]);
assert.equal(policies.size,63);
// Additional assignments overlap earlier policies. Preserve the first
// partition while recording distinct group, area and combat capabilities.
const folder='campaign/spell-build/integration/';
for(const name of ['overnight-world-area','overnight-combat','overnight-combat-hold']){
  const path=folder+name+'.cjs';
  pins[path]=createHash('sha256').update(readFileSync(resolve(__dirname,'../..',path))).digest('hex');
}
const area=require('../../campaign/spell-build/integration/overnight-world-area.cjs');
const combat=require('../../campaign/spell-build/integration/overnight-combat.cjs');
for(const id of area.areaIds){
  assert(!policies.has(id));
  policies.set(id,'reviewed-point');
}
for(const id of area.groupIds)assert(policies.has(id));
for(const id of combat.ids)if(!policies.has(id))policies.set(id,'room-opponent');
const actual=new Map(field.rows.map(r=>[r.id,r]));
const measurements=new Map(groups.quotes.map(r=>[r.id,r]));
assert.equal(actual.size,field.ids);
assert.equal(measurements.size,area.ids.length);
assert(area.ids.every(id=>measurements.has(id)));
assert.equal(field.quotedRanks,field.rows.reduce((n,r)=>n+r.quoted.length,0));
assert.equal(field.reached,field.rows.filter(r=>r.quoted.length).length);
for(const r of actual.values()){
  assert(policies.has(r.id));
  assert(r.quoted.every(n=>r.funded.includes(n)&&r.earned.includes(n)));
}
const rows=[];
for(const [id,subject] of policies){
  const spell=source.spells.find(s=>s.id===id),a=access.rows.find(x=>x.id===id);
  assert.equal(spell.level,a.level);
  const examples=earned.rows.filter(r=>r.id===id);
  assert.deepEqual(examples.map(e=>e.actor).sort(),['ally','hero']);
  for(const x of examples){
    assert(a.earned.some(r=>r.actor===x.actor&&r.ref===x.ref&&r.acquired===x.acquired));
    assert(x.ranks.includes(a.level)&&x.ranks.every(r=>Number.isInteger(r)&&r>=a.level&&r<=(a.level?7:0)));
  }
  const {level,candidates,conditional,aliases,held}=a;
  const history=examples.map(({actor,ref,cls,acquired,ranks,ritual})=>({actor,ref,cls,acquired,ranks,ritual}));
  const example=actual.get(id);
  if(example)assert.equal(level,example.level);
  const measurement=measurements.get(id);
  const payments=groups.paidReplay.filter(r=>r.id===id);
  rows.push({id,level,source:spell.source,subject,
    fieldExample:example??null,areaOrGroupQuote:measurement??null,areaOrGroupPayments:payments,
    group:area.groupIds.includes(id),roomPolicy:combat.ids.includes(id),priorReferences:{candidates,conditional,aliases,held},history});
}
rows.sort((a,b)=>a.level-b.level||(a.id<b.id?-1:1));
const summary={ids:rows.length,fieldQuotes:field.reached,fieldRanks:field.quotedRanks,
  separateAreaOrGroupQuotes:measurements.size,areaOrGroupPaidReplays:groups.paidReplay.length,
  single:63,area:area.areaIds.length,group:area.groupIds.length,room:combat.ids.length,byLevel:Array.from({length:8},(_,n)=>rows.filter(r=>r.level===n).length),
  priorReferences:{},priorHistories:rows.length*2,
  priorHigherRankExamples:rows.filter(r=>r.history.some(h=>h.ranks.some(n=>n>r.level))).length,
  priorRitualExamples:rows.filter(r=>r.history.some(h=>h.ritual)).length};
for(const key of ['candidates','conditional','aliases','held'])
  summary.priorReferences[key]=rows.reduce((n,r)=>n+r.priorReferences[key],0);
console.log(JSON.stringify({task:'N3',edition:access.edition,
  scope:'N2 and N4 policies joined to prior synthetic access records, N11 alternative field careers and separate N2.2 results. No current actor, slot or offer is implied.',
  pins,summary,rows},null,2));
