'use strict';
const assert=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.creator2;
const E=require('../campaign/dm-house-events43.cjs');
const {collect}=require('../campaign/session-utility57.cjs');
const id='prayer-of-healing';
function scene(k){
  const d=K.defaults('cleric'),f=K.defaults('fighter');
  const partyBuild=K.party(k==='hero'?d:f,{...(k==='hero'?f:d),name:'Pip'});
  const s=E.start({inventory:{entry:'road'}},{play:'a'.repeat(32),seed:248,partyBuild});
  s.actor=k;
  for(const level of [2,3]){
    const a=s.sheets[k],{picks}=C.growth.options(a,level);
    if(level===3)picks['growth-spell-prepared'][5]=id;
    s.sheets[k]=C.growth.apply(a,{level,picks});
  }
  s.members.hero.position=[1,0,0];s.members.ally.position=[1,1,0];
  s.members[k].light={kind:'torch',until:601};
  for(const b of Object.values(s.sheets))b.hp=1;
  return s;
}
function choices(s,edge=true){
  const out=[];
  collect(E,s,(op,key,label,verb,h)=>out.push({op,key,label,verb,run:h.run}),()=>edge);
  return out;
}
for(const k of ['hero','ally']){
  const s=scene(k),other=k==='hero'?'ally':'hero';
  assert.equal(choices(s).length,0);
  const a=s.sheets[k]=C.longRest(s.sheets[k]);a.hp=1;
  s.members[other].drain=1;
  s.checkAids=[{caster:k,target:k,id:'guidance',until:60}];
  const before=structuredClone(s),menu=choices(s);
  assert.deepEqual(structuredClone(s),before);
  assert.deepEqual(menu.map(c=>c.key.target),['hero','ally','both']);
  assert.deepEqual(choices(s,false).map(c=>c.key.target),[k]);
  for(const alter of [q=>q.delays.push({at:600}),q=>q.fight={},q=>q.pending={},
    q=>q.world.smoke=['road'],q=>q.sheets[k].slots[1]=0,q=>q.members[k].light.until=600]){
    const q=structuredClone(s);alter(q);
    assert.equal(choices(q).length,0);
  }
  const rows=[];assert.match(menu[2].label,/10 minutes · Ends current concentration/);
  menu[2].run(rows);
  assert.equal(s.clock,600);assert.equal(s.dice,2);assert.equal(s.checkAids,undefined);
  assert.deepEqual([...a.slots],[4,1,0]);
  const {rolls,bonus,restored}=rows.at(-1).data;
  assert.equal(bonus,C.profile(a).mods.wis+4);
  for(const {target,healed} of restored){
    const b=s.sheets[target];
    assert.equal(healed,Math.min(C.profile(b).maxHp-s.members[target].drain-1,rolls[0]+rolls[1]+bonus));
    assert.equal(b.hp,1+healed);
  }
}
console.log('Prayer of Healing: both seats, real preparation, shared dice, time, focus, drain and refused choices passed.');
// Full quote/confirm/replay through the House writer using its real
// constrained level choices. No test may grant a slot via the menu.
const {yard}=require('./spell-house-return.cjs');
const H=C.house43,creator=H.creator;
const dm=yard(s=>{
  for(const level of [2,3]){
    const a=s.sheets.hero,picks=H.level(a,level).picks;
    if(level===3)picks['growth-spell-prepared'][0]=id;
    const step={level,picks};
    H.checkAdvance(a,step);
    s.sheets.hero=C.growth.apply(a,step);
  }
  s.sheets.hero=C.longRest(s.sheets.hero);
  s.members.hero.light={kind:'torch',until:1000};
  for(const a of Object.values(s.sheets))a.hp=1;
  s.checkAids=[{caster:'hero',target:'hero',id:'guidance',until:60}];
});
const initial=dm.start({play:'c'.repeat(32),seed:4,
  partyBuild:creator.party(creator.defaults('cleric'),{...creator.defaults('fighter'),name:'Pip'})});
const go=(s,filter)=>dm.choose(s,{head:dm.head(s),id:dm.scene(s).actions.find(filter).id});
const review=go(initial,a=>a.target?.id===id&&a.target.target==='both');
assert.match(dm.view(review).actions[0].label,/Ends current concentration/);
const kept=go(review,a=>a.op==='cancel');
assert.deepEqual(kept.play.checkAids,initial.play.checkAids);
assert.equal(kept.play.clock,0);assert.equal(kept.play.dice,0);
const done=go(dm.restore(structuredClone(review),dm.head(review)),a=>a.op==='confirm');
assert.equal(done.play.clock,600);assert.equal(done.play.dice,2);
assert.equal(done.play.sheets.hero.slots[1],1);assert.equal(done.play.checkAids,undefined);
assert.deepEqual(dm.restore(structuredClone(done),dm.head(done)),done);
console.log('PASS Prayer of Healing · ordinary review, keep, replace, both recipients, single debit, cold replay.');
