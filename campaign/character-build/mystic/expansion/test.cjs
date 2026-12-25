'use strict';
// Offline source and projection tests. No live reader, awards or journals.
const assert=require('node:assert/strict');
const {plain}=require('../../validate.cjs');
const {source,orders,disciplines,talents,defaults,profile,checkTables,apply}=require('./index.cjs');
const ua=require('../ua-powers/index.cjs');
plain({source,orders,disciplines,talents});
assert.equal(talents.length,0);
const expected={
  avatar:[6,26,19,45],awakened:[6,23,16,24],immortal:[6,23,21,41],nomad:[6,25,20,31],'wu-jen':[7,34,22,46]
};
for(const [family,counts] of Object.entries(expected)){
  const group=disciplines.filter(d=>d.family===family),modes=group.flatMap(d=>d.modes);
  assert.deepEqual([group.length,modes.length,modes.filter(m=>m.costs.length).length,modes.flatMap(m=>m.costs).length],counts);
}
const modes=disciplines.flatMap(d=>d.modes);
const ids=[...disciplines,...disciplines.map(d=>d.focus),...modes].map(d=>d.id);
assert.equal(ids.length,new Set(ids).size);
assert.ok(ids.every(id=>/^exp-[a-z0-9]+(-[a-z0-9]+)*$/.test(id)));
for(const power of modes){
  if(!power.costs.length){
    assert.equal(power.excluded,'above-level-5-limit');
    assert.ok(power.minimumPsi>5);
    continue;
  }
  assert.ok(power.effect&&power.target&&power.timing&&power.duration);
  assert.equal(power.minLevel,power.requiresMode?3:power.costs[0]<=2?1:power.costs[0]===3?3:5);
  for(const cost of power.costs){
    assert.ok(Number.isSafeInteger(cost)&&cost>=0&&cost<=5);
    plain(ua.scale(power,cost,5));
  }
}
const mode=name=>modes.find(m=>m.id==='exp-'+name);
const at=(name,n)=>ua.scale(mode(name),n,5).effect;
assert.deepEqual(mode('restore-memory').costs,[2,3,5]);
assert.throws(()=>at('restore-memory',4));
assert.equal(at('restore-memory',5).restoreSlot,3);
assert.equal(at('bestial-companion',2).species,'blue-jay');
assert.equal(at('bestial-companion',5).species,'eagle');
assert.equal(at('exaltation',5).temp,30);
assert.equal(at('introspection',2).add.sides,8);
assert.deepEqual(mode('solar-flare').aliases,['Sunburst']);
assert.equal(mode('intervene'),undefined);
assert.deepEqual(modes.filter(m=>m.costs.includes(0)).map(m=>m.requiresMode),['exp-elegy']);
const allModes=[...modes,...ua.disciplines.flatMap(d=>d.modes)];
const elegy=Object.values(mode('elegy').effect.byCreatureType);
assert.equal(elegy.length,14);
for(const id of elegy)assert.equal(allModes.filter(m=>m.id===id&&m.costs.includes(5)).length,1);

assert.deepEqual(orders.map(o=>[o.id,o.bonus,...o.fixed]),[
  ['ascetic',1,'brute-force'],['blade',0],['unbound',1,'exp-mastery-of-time'],
  ['exorcist',1],['faceless',1],['clairvoyant',1]
]);
const build=(order,level,actor='hero')=>profile({actor,order,level,picks:defaults(order,level)});
for(const {id,features} of orders){
  assert.ok(features.every(f=>[1,3,5].includes(f.level)));
  assert.throws(()=>build(id,6));
  assert.throws(()=>profile({actor:'hero',order:id,level:1,picks:{extra:true}}));
}
assert.throws(()=>build('unbound',1,'foe'));
for(const [key,limit,forms,omens,die] of [[1,0,0,2,6],[2,0,0,2,6],[3,1,3,2,6],[4,1,3,2,6],[5,2,5,3,8]]){
  const exorcist=build('exorcist',key);
  assert.equal(exorcist.spiritLimit,limit);
  assert.equal(exorcist.spiritsPerDay,limit);
  assert.equal(exorcist.spirits.length,limit?8:0);
  assert.equal(build('faceless',key).forms.length,forms);
  assert.equal(build('clairvoyant',key).omensPerDay,omens);
  assert.equal(build('ascetic',key).unarmed.die,die);
  assert.equal(build('blade',key).techniques.length,key<3?0:4);
}
assert.deepEqual(build('unbound',2).minimumD20ByState,{stable:19});
assert.deepEqual(build('unbound',3).minimumD20ByState,{inert:21,stable:19,active:13,volatile:7,dangerous:1});
assert.deepEqual(build('blade',3).techniques[1].costs,[3,5]);
assert.equal(build('clairvoyant',3).cards.length,20);
const bad=structuredClone(orders);
bad.find(o=>o.id==='unbound').features.find(f=>f.surges).surges.pop();
assert.throws(()=>checkTables(bad),/Incomplete expansion table/);
const sheet=(order,armor=null,shield=false)=>apply({actor:'hero',order,level:5,mods:{str:3,dex:2,int:4},proficiency:3,
  orderBenefits:build(order,5),ac:14,equipment:{armor,shield,ac:14},skillBonuses:{},training:{armor:['light'],weapons:['simple'],skills:[]}});
assert.equal(sheet('ascetic').ac,16);
assert.equal(sheet('ascetic','studded').ac,14);
assert.equal(sheet('ascetic',null,true).ac,14);
assert.equal(sheet('ascetic').orderBenefits.unarmed.ability,'str');
assert.deepEqual(sheet('blade').training.armor,['light','medium','heavy','shields']);
assert.equal(sheet('faceless').skillBonuses.Deception,7);
assert.equal(sheet('faceless').skillBonuses.Intimidation,4);
assert.equal(sheet('exorcist').orderBenefits.ward.reduction,7);
const ally=build('faceless',3,'ally');
ally.forms.shift();
assert.equal(build('faceless',3).forms.length,3);
console.log('Mystic Expansion passed · 6 Orders · 31 focuses · 98 modes · 187 prices · 33 over cap · 14 Elegy links');
