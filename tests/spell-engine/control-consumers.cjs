'use strict';
// Public fixtures only. Exercise the routines that consume the conditions,
// including dice ordering for a later action by the affected creature.
const {test}=require('node:test');
const {assert,setup,point,paid}=require('../dm-spell-instant.cjs');
const {pilot}=require('./pilot.cjs');
const Static=require('../../campaign/spell-levels/5/synaptic-static.cjs');
const Bolt=require('../../campaign/spell-levels/0/fire-bolt.cjs');
const Conditions=require('../../campaign/spell-engine/conditions.cjs');
const Attacks=require('../../campaign/spell-engine/attacks.cjs');
const Saves=require('../../campaign/spell-engine/saves.cjs');
const Support=require('../../campaign/spell-support.cjs');
const Focus=require('../../campaign/spell-focus.cjs');
const never=()=>assert.fail('unexpected roll');
function roll(tape,run){
  let i=0;
  const out=run(sides=>{
    assert.equal(sides,tape[i]?.[0],'die '+i);
    return tape[i++][1];
  });
  assert.equal(i,tape.length);
  return out;
}
function attack(s,actor,tape){
  const effect={...Bolt.spec({rank:0,characterLevel:1}),attack:2};
  return roll(tape,draw=>Attacks.apply(s,{actor,id:Bolt.id},effect,{ids:['guardian'],cover:[0]},draw))[0];
}
for(const caster of ['hero','ally'])test(caster+' · Synaptic Static affects attacks, checks and damage concentration rolls',()=>{
  const f=setup(Static,caster),actor=f.other;
  f.q.targets=[];f.q.point=point(8);
  f.s.units.guardian.scores.int=2;
  const original=paid(f);
  assert.deepEqual(original.effects.map(e=>[e.spell,e.target]),[[Static.id,actor]]);
  for(const mode of ['active','suppressed','expired']){
    const s=structuredClone(original),active=mode==='active';
    if(mode==='suppressed')s.effects[0].suppressed=true;
    Support.advance(s,mode==='expired'?60:59);
    assert.equal(s.effects.length,Number(mode!=='expired'));
    const link={target:actor,concentration:true,start:s.clock,until:s.clock+60};
    s.effects.push({...link,spell:'bless',instance:3,caster:actor,rank:1},
      {...link,spell:'guidance',instance:4,caster,rank:0});
    const penalty=n=>active?[[6,n]]:[];
    const hit=attack(s,actor,[[20,10],[4,2],...penalty(4),...active?[]:[[10,3]]]);
    assert.equal(hit.attack.penalty,active?4:undefined);
    assert.equal(hit.attack.total,active?10:14);
    assert.equal(hit.attack.passes,!active);
    const result=roll([[20,3],[20,10],[4,2],...penalty(3)],draw=>
      Support.abilityCheck(s,actor,{dc:14,mod:2,advantage:1,guidance:4},draw));
    assert.equal(result.penalty,active?3:undefined);
    assert.equal(result.total,active?11:14);
    assert.equal(result.passes,!active);
    assert(!s.effects.some(e=>e.instance===4));
    // An ordinary Constitution save uses Bless but never the penalty.
    const ordinary=roll([[20,10],[4,2]],draw=>Saves.save(s,actor,'con',12,0,draw));
    assert.equal(ordinary.passes,true);
    const dice=[[20,6],[4,3],...penalty(5)];
    const after=roll(dice,draw=>Focus.stage(s,{revision:s.revision,actor,instance:3,reason:'damage',damage:8},draw));
    assert.deepEqual(after.lastFocus.rolls,dice.map(([sides,value])=>({sides,value})));
    assert.equal(after.lastFocus.total,active?6:11);
    assert.equal(after.lastFocus.ended,active);
    assert.equal(!!Focus.current(after,actor),!active);
    assert.equal(Focus.current(s,actor).instance,3);
    if(active){
      s.units.guardian.ac=25;
      const crit=attack(s,actor,[[20,20],[4,1],[6,6],[10,4],[10,7]]);
      assert.equal(crit.attack.total,17);
      assert(crit.attack.passes&&crit.attack.crit);
      assert.equal(crit.delta.damage,11);
    }
  }
});
test('Petrification stops action, speech and movement and grants advantage without a close-range critical',()=>{
  const {state:s}=pilot(),id='guardian',u=s.units[id];
  u.position.q=1;
  u.saves={str:20,dex:20,con:2};
  u.conditions.push({kind:'petrified',id:'stone'});
  const t=Conditions.traits(s,id);
  assert(t.incapacitated&&!t.canAct&&!t.canMove&&!t.canSpeak&&!t.paralyzed);
  for(const key of ['str','dex']){
    const save=Saves.save(s,id,key,1,5,never);
    assert(save.automatic&&!save.passes);
    assert.deepEqual(save.die,[]);
  }
  assert(roll([[20,8]],draw=>Saves.save(s,id,'con',10,0,draw)).passes);
  const hit=attack(s,'hero',[[20,2],[20,15],[10,7]]);
  assert.equal(hit.attack.kept,15);
  assert.equal(hit.attack.crit,false);
  assert.equal(hit.delta.damage,3);
  Conditions.remove(s,id,'stone');
  const free=Conditions.traits(s,id);
  assert(free.canMove&&free.canSpeak&&free.canAct);
  assert.equal(attack(s,'hero',[[20,15],[10,7]]).delta.damage,7);
});
test('Petrification resists every damage type once and leaves innate resistances intact',()=>{
  const {state:s}=pilot(),id='guardian',u=s.units[id];
  u.hp=u.maxHp=200;
  u.resist=['cold'];
  s.effects.push({spell:'flesh-to-stone',caster:'hero',instance:2,target:id,condition:'petrified',
    conditionId:'stone',start:0,until:null});
  const types=['acid','bludgeoning','cold','fire','force','lightning','necrotic','piercing',
    'poison','psychic','radiant','slashing','thunder'];
  for(const magical of [true,false]){
    const event={id};
    Attacks.damage(s,event,types.map(type=>({type,sum:7})),{magical},never);
    assert.deepEqual(event.delta.entries.map(e=>[e.type,e.value]),types.map(type=>[type,3]));
    assert.equal(event.delta.damage,39);
    assert.deepEqual(u.resist,['cold']);
  }
  s.effects[0].suppressed=true;
  const event={id};
  Attacks.damage(s,event,[{type:'cold',sum:7},{type:'fire',sum:7}],{},never);
  assert.equal(event.delta.damage,10);
});
test('Dance and magical restraint hinder attacks and Dex. Sickness hinders attacks and checks only',()=>{
  for(const spell of ['ottos-irresistible-dance','flesh-to-stone','eyebite']){
    const {state:s}=pilot(),sick=spell==='eyebite';
    const effect={caster:'ally',spell,instance:7,rank:6,target:'hero',start:0,until:60,concentration:true};
    if(sick){
      s.effects.push({...effect,target:'ally',anchor:true});
      effect.mode='sickened';
    }
    if(spell==='flesh-to-stone')Object.assign(effect,{condition:'restrained',conditionId:'stone'});
    s.effects.push(effect);
    s.units.hero.saves={dex:0};
    s.units.hero.ac=s.units.guardian.ac=30;
    const check=()=>Support.abilityCheck(s,'hero',{dc:15,mod:1},()=>4);
    const save=()=>Saves.save(s,'hero','dex',15,0,()=>4);
    const incoming=()=>Attacks.apply(s,{actor:'ally',id:Bolt.id},
      {...Bolt.spec({rank:0,characterLevel:1}),attack:2},{ids:['hero'],cover:[0]},()=>4)[0].attack;
    assert.equal(Conditions.traits(s,'hero').canMove,sick);
    assert.equal(attack(s,'hero',[[20,16],[20,3]]).attack.kept,3);
    assert.equal(check().die.length,sick?2:1);assert.equal(save().die.length,sick?1:2);
    assert.equal(incoming().die.length,sick?1:2);
    if(sick)s.effects[0].suppressed=true;
    else if(spell==='flesh-to-stone')effect.suppressed=true;
    else s.units.hero.conditionImmunities=['charmed'];
    assert(Conditions.traits(s,'hero').canMove);
    assert.equal(check().die.length,1);assert.equal(save().die.length,1);assert.equal(incoming().die.length,1);
    assert.equal(attack(s,'hero',[[20,10]]).attack.kept,10);
  }
});
test('Personal effects are reversible and Haste recovery follows ending, never suppression',()=>{
  const L=require('../../campaign/spell-engine/links.cjs');
  const {state:s,engine,choice}=pilot();
  s.turnNo=1;s.units.hero.saves={dex:1,str:1,con:1,wis:1};
  const src=spell=>({caster:'ally',target:'hero',spell,instance:7,rank:3,concentration:true,start:0,until:60});
  const die=()=>8;
  function save(k){return Saves.save(s,'hero',k,10,0,die)}
  const haste=src('haste');
  s.effects=[haste];assert.deepEqual(save('dex').die,[8,8]);
  const off=L.event(s,{kind:'suppress',by:'gate',until:3,reviewed:true,source:haste,revision:s.revision},never);
  assert(!off.hasteRecovery);
  const active=L.advance(off,3);assert(!active.hasteRecovery);
  for(const ended of [L.advance(active,57),L.event(active,{kind:'dispel',actor:'hero',target:'hero',
    rank:3,mod:1,reviewed:true,revision:active.revision},never)]){
    assert.equal(ended.hasteRecovery.hero.instance,7);
    const t=Conditions.traits(ended,'hero');assert(!t.canMove&&!t.canAct&&!t.incapacitated);
  }
  s.effects=[src('slow')];assert.equal(save('dex').mod,-1);
  s.effects=[src('gaseous-form')];assert.throws(()=>engine.quote(s,choice));
  assert(!Conditions.traits(s,'hero').canSpeak);
  for(const k of ['dex','con','str'])assert.equal(save(k).die.length,2);
  assert.equal(save('wis').die.length,1);
  const hit={id:'hero'};Attacks.damage(s,hit,{type:'cold',sum:7},{magical:false},never);
  assert.equal(hit.delta.damage,3);
  s.effects=[{...src('bestow-curse'),condition:'curse',curse:'ability',ability:'wis',conditionId:'hex'}];
  assert.equal(save('wis').die.length,2);
  for(const ability of ['wis','str'])assert.equal(Support.abilityCheck(s,'hero',
    {dc:11,mod:1,ability},die).die.length,ability==='wis'?2:1);
  s.effects=[{...src('blink'),concentration:false}];
  assert.deepEqual(L.event(s,{kind:'dispel',actor:'hero',target:'hero',rank:3,mod:1,
    reviewed:true,revision:s.revision},never).effects,[]);
});
