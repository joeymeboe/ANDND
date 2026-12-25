'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {damage}=require('../../campaign/spell-engine/attacks.cjs');
const support=require('../../campaign/spell-support.cjs');
const cold=s=>JSON.parse(JSON.stringify(s));
const no=()=>assert.fail('unexpected roll');
const target='hero';
function state(){
  return {clock:0,revision:1,casters:{hero:{actor:target}},
    units:{hero:{type:'humanoid',hp:26,maxHp:60,conSave:0,conditions:[],resist:['necrotic']}},
    effects:[{instance:1,spell:'detect-magic',caster:target,target,concentration:true,start:0,until:600,rank:1}]};
}
function strike(s,opt,sum,draw=no){
  const event={id:target};damage(s,event,{type:'necrotic',sum},opt,draw);
  return [event.delta.damage,event.hp,event.focus?.dc,event.focus?.ended];
}
test('Harm applies save, defenses and floor in sequence, checks actual loss and never spends a ward at one HP',()=>{
  const s=state();
  s.effects.push({instance:2,spell:'death-ward',caster:target,target,start:0,until:600,rank:4});
  assert.deepEqual(strike(cold(s),{savedHalf:true,floor:1},63,()=>10),[15,11,10,false]);
  assert.deepEqual(strike(s,{floor:1},63,()=>11),[25,1,12,true]);
  assert.deepEqual(strike(s,{floor:1},12),[0,1,undefined,undefined]);
  assert.deepEqual(s.effects.map(r=>r.spell),['death-ward']);
  s.units.hero.temp=1;
  assert.deepEqual(strike(s,{floor:1},12),[1,1,undefined,undefined]);
  assert.equal(s.units.hero.temp,0);
  const both=state();both.units.hero.temp=5;
  assert.deepEqual(strike(both,{floor:1},63,()=>14),[30,1,15,true]);
});
test('Unreduced necrotic cost bypasses resistance on self, checks focus once and preserves immunity',()=>{
  const s=state(),other=cold(s);
  assert.deepEqual(strike(s,{unreduced:true},24,()=>12),[24,2,12,false]);
  other.units.hero.immune=['necrotic'];
  assert.deepEqual(strike(other,{unreduced:true},24),[0,26,undefined,undefined]);
  assert.throws(()=>strike(other,{floor:1,unreduced:true},5));
  assert.throws(()=>damage(other,{id:target},{type:'fire',sum:5},{unreduced:true},no));
  for(const [sum,dead] of [[32,false],[91,true]]){
    const t=state();t.units.hero.temp=5;
    const out=strike(t,{unreduced:true},sum);
    assert.equal(out[0],sum);assert.equal(out[1],0);assert.equal(out[3],true);
    assert.equal(!!t.units.hero.dead,dead);assert.equal(t.units.hero.temp,0);
  }
});
function sick(){
  const s=state(),u=s.units.hero;
  u.maxHp=30;u.hp=30;
  u.conditions=[{id:'harm-1',kind:'disease',spell:'harm',loss:30,until:12},{id:'other',kind:'disease'}];
  return s;
}
test('Curing Harm restores the maximum once. Heal then heals, Lesser Restoration only cures its selection',()=>{
  const s=sick(),other=cold(s),heal=cold(s);
  const cure=(s,condition)=>support.apply(s,{id:'lesser-restoration',targets:[target],condition},{},no);
  cure(s,'harm-1');assert.throws(()=>cure(s,'harm-1'));
  assert.equal(s.units.hero.hp,30);assert.equal(s.units.hero.maxHp,60);
  assert.deepEqual(s.units.hero.conditions,[{id:'other',kind:'disease'}]);
  cure(other,'other');assert.equal(other.units.hero.maxHp,30);
  support.apply(heal,{id:'heal',targets:[target]},{heal:{count:0,sides:0,flat:70}},no);
  assert.deepEqual(heal.units.hero.conditions,[]);
  assert.equal(heal.units.hero.hp,60);assert.equal(heal.units.hero.maxHp,60);
  assert.deepEqual(support.advance(heal,20),[]);assert.equal(heal.units.hero.maxHp,60);
});
test('Crossing the deadline in a jump matches cold steps including the next Regenerate tick',()=>{
  const s=sick();
  s.effects.push({instance:3,spell:'regenerate',caster:target,target,start:0,until:3600,rank:7});
  const jump=cold(s),events=support.advance(jump,18);
  assert.deepEqual(support.advance(s,11),[]);assert.equal(s.units.hero.maxHp,30);
  const mid=cold(s);
  assert.deepEqual(support.advance(mid,1),events);assert.equal(events.length,1);
  assert.equal(mid.units.hero.maxHp,60);assert.equal(mid.units.hero.hp,30);
  assert.deepEqual(support.advance(mid,6),[]);assert.deepEqual(mid,jump);assert.equal(jump.units.hero.hp,31);
});
