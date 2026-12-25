'use strict';
// A1/A2 through the actual decision and damage readers. No patched loader.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {pilot,library,scene}=require('./pilot.cjs');
const {earned}=require('../dm-spell-earned.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {damage}=require('../../campaign/spell-engine/attacks.cjs');
const {save}=require('../../campaign/spell-engine/saves.cjs');
const C=require('../../campaign/spell-engine/conditions.cjs');
const {advance}=require('../../campaign/spell-support.cjs');
const Timing=require('../../game/spell-timing.js');
const energy=require('../../campaign/spell-levels/3/protection-from-energy.cjs');
const fortress=require('../../campaign/spell-levels/3/intellect-fortress.cjs');
const beacon=require('../../campaign/spell-levels/3/beacon-of-hope.cjs');
const stone=require('../../campaign/spell-levels/4/stoneskin.cjs');
const engine=create(library,scene,[energy,fortress,beacon,stone]);
const never=()=>assert.fail('unexpected die');
const copy=structuredClone;
function setup(actor,id,otherSpell){
  const {state:s,other}=pilot(actor);
  s.units.guardian.position.q=1;
  for(const u of Object.values(s.units)){
    Object.assign(u,{hp:100,maxHp:100,saves:{int:0,wis:0,cha:0,con:0,death:0}});
  }
  function profile(k,spell){
    const p=earned(k,spell).caster;
    p.components={canSpeak:true,freeHands:1,armorProficient:true,focusTypes:[],items:[
      {id:'dust',owner:k,type:'diamond-dust',quantity:1,copper:10000}]};
    return p;
  }
  s.casters[actor]=profile(actor,id);
  if(otherSpell)s.casters[other]=profile(other,otherSpell);
  return {s,other};
}
function cast(s,actor,id,rank,targets=['guardian'],draw=never,choice={}){
  const q={schema:1,revision:s.revision,actor,id,rank,mode:'slot',provider:'class',trigger:null,targets,...choice};
  const before=copy(s),quote=engine.quote(s,q);
  const out=engine.commit(s,q,quote,null,draw);
  assert.deepEqual(s,before);
  const pool='slot-'+rank;
  assert.equal(out.casters[actor].pools[pool].remaining,s.casters[actor].pools[pool].remaining-1);
  return out;
}
function hit(source,types,options={}){
  const s=copy(source),event={id:'guardian'};
  damage(s,event,types.map(type=>({type,sum:11})),options,never);
  assert.deepEqual(s.units.guardian.resist,source.units.guardian.resist);
  return event.delta.entries.map(e=>e.value);
}
function checkSave(s,key,advantage,disadvantage=false){
  const dice=[5,17];
  const out=save(s,'guardian',key,15,0,sides=>{assert.equal(sides,20);return dice.shift()},disadvantage);
  const best=advantage&&!disadvantage;
  assert.deepEqual(out.die,advantage===disadvantage?[5]:[5,17]);
  assert.equal(out.passes,best);
}
test('energy and psychic resistance combine with innate defenses and follow their own links',()=>{
  const {s,other}=setup('hero',energy.id,fortress.id);
  s.units.guardian.resist=['cold','psychic'];
  const first=cast(s,'hero',energy.id,3,['guardian'],never,{decision:'fire'});
  first.turn=Timing.next(first.turn,other);
  const joined=cast(first,other,fortress.id,4,['guardian',other]);
  const types=['fire','psychic','cold','lightning'];
  assert.deepEqual(hit(joined,types),[5,5,5,11]);
  assert.deepEqual(hit(joined,types,{savedHalf:true}),[2,2,2,5]);
  assert.equal(C.resistances(joined,'guardian').length,3);
  assert.deepEqual(C.resistances(joined,'hero'),[]);
  joined.units.guardian.resist=['cold'];
  assert.deepEqual(hit(joined,types),[5,5,5,11]);
  for(const key of ['int','wis','cha'])checkSave(joined,key,true);
  checkSave(joined,'int',true,true);
  for(const key of ['con','death'])checkSave(joined,key,false);
  const newer={...joined.effects[0],caster:'third',instance:8,decision:'lightning',start:1,until:2};
  joined.effects.push(newer);
  assert.deepEqual(hit(joined,types),[5,5,5,11]);
  advance(joined,1);
  assert.deepEqual(hit(joined,types),[11,5,5,5]);
  advance(joined,1);
  assert.deepEqual(hit(joined,types),[5,5,5,11]);
  joined.effects.find(e=>e.spell===fortress.id&&e.target==='guardian').suppressed=true;
  assert.deepEqual(hit(joined,types),[5,11,5,11]);
  checkSave(joined,'int',false);
  advance(joined,3598);
  assert.deepEqual(hit(joined,types),[11,11,5,11]);
});
test('Stoneskin spends one dust and requires an explicitly nonmagical source',()=>{
  const {s}=setup('ally',stone.id);
  const next=cast(s,'ally',stone.id,4);
  assert.equal(next.casters.ally.components.items[0].quantity,0);
  const types=['bludgeoning','piercing','slashing','fire'];
  for(const options of [{},{magical:true},{magical:null}])assert.deepEqual(hit(next,types,options),[11,11,11,11]);
  const mundane={magical:false};
  assert.deepEqual(hit(next,types,mundane),[5,5,5,11]);
  Object.assign(next.units.guardian,{resist:['piercing'],vulnerable:['slashing'],immune:['bludgeoning']});
  assert.deepEqual(hit(next,types,mundane),[0,5,10,11]);
  next.effects[0].suppressed=true;
  assert.deepEqual(hit(next,types,mundane),[0,5,22,11]);
  next.effects[0].suppressed=false;
  advance(next,3600);
  assert.deepEqual(hit(next,types,mundane),[0,5,22,11]);
});
test('Beacon maximizes only its own recipients from one shared roll, respecting HP caps and expiry',()=>{
  const id='mass-healing-word',{s,other}=setup('hero',beacon.id,id);
  for(const u of Object.values(s.units))u.hp=2;
  s.units.hero.maxHp=13;
  const lit=cast(s,'hero',beacon.id,3,['hero','guardian']);
  lit.turn=Timing.next(lit.turn,other);
  for(const key of ['wis','death'])checkSave(lit,key,true);
  checkSave(lit,'cha',false);
  const targets=['hero',other,'guardian'];
  function heal(state,hp){
    const out=cast(state,other,id,5,targets,(sides,i)=>{assert.equal(sides,4);return [1,2,1][i]});
    assert.deepEqual(out.last.rolls.map(d=>d.value),[1,2,1]);
    assert.deepEqual(targets.map(k=>out.units[k].hp),hp);
  }
  heal(lit,[13,10,18]); // 3d4 + 4. Ordinary gain 8, maximum 16.
  const full=cast(lit,other,id,5,['hero','guardian']);
  assert.deepEqual(full.last.rolls,[]);
  assert.deepEqual(targets.map(k=>full.units[k].hp),[13,2,18]);
  const blocked=copy(lit);
  blocked.units.guardian.noHealing=true;
  heal(blocked,[13,10,2]);
  lit.effects.find(e=>e.target==='guardian').suppressed=true;
  heal(lit,[13,10,10]);
  checkSave(lit,'death',false);
  advance(lit,60);
  heal(lit,[10,10,10]);
});
test('Beacon preserves flat healing and multiple sources of advantage use only two dice',()=>{
  const {s,other}=setup('ally',beacon.id,'heal');
  s.units.guardian.hp=1;
  const lit=cast(s,'ally',beacon.id,3);
  lit.turn=Timing.next(lit.turn,other);
  lit.feastBenefits={earlier:{target:'guardian',start:0,until:3600,gain:8}};
  assert.equal(C.saveAdvantage(lit,'guardian','wis'),1);
  checkSave(lit,'wis',true);
  const out=cast(lit,other,'heal',7);
  assert.deepEqual(out.last.rolls,[]);
  assert.equal(out.units.guardian.hp,81);
});
