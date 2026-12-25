'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {check,integer,key}=require('../rules-expansion/record.cjs');
const Rolls=require('../spell-engine/rolls.cjs');
const {harm,save,modifiers}=require('./effects.cjs');

// A normal, pending d20 before outcome commitment. Suspended interrupts
// retain the selected subject. No advantage, opposed luck or extra dice.
function luck(s,o){
  const v=s.units[o.actor];
  check(v.hp&&!v.incapacitated&&v.luck>0);
  const {prior,kind,source,target,pending,revision,id}=o.trigger;
  check(key(id)&&!s.luckUsed.includes(id)&&pending===true&&revision===s.revision&&
    ['attack','save','check'].includes(kind)&&Object.hasOwn(s.units,source)&&
    (source===o.actor||kind==='attack'&&target===o.actor)&&
    (kind!=='attack'||Object.hasOwn(s.units,target)&&!(s.units[source].luck&&s.units[target].luck)));
  const spec={kind,mod:prior.mod,dc:prior.dc};
  check(equal(prior,Rolls.resolve(spec,()=>prior.die[0])));
  return draw=>{
    const alternate=Rolls.resolve(spec,draw);
    v.luck--;
    s.luckUsed.push(id);
    s.pending={actor:o.actor,id,prior,alternate};
    return {id,values:[prior.kept,alternate.kept]};
  };
}
function choose(s,o){
  check(s.pending?.actor===o.actor&&o.id===s.pending.id&&['prior','alternate'].includes(o.keep));
  return ()=>{
    const {id}=s.pending,roll=s.pending[o.keep];
    delete s.pending;
    return {id,roll};
  };
}
function drain(s,o,p,a,v,draw){
  if(p.kind!=='grant')Object.assign(a.concentration,{price:p.cost,recipient:o.target});
  const result={save:save(s,o,'con',draw)};
  if(!result.save.passes){
    result.roll=Rolls.dice(draw,8,p.cost);
    result.damage=harm(v,'necrotic',result.roll.sum,false,undefined,s);
  }
  return result;
}
function bolt(s,p,o,v,draw){
  const attack=Rolls.resolve({kind:'attack',mod:s.seats[o.actor].dc-8,dc:v.ac,
    advantage:Number(!!o.advantage)+modifiers(s,'attack',o.actor,o.target).advantage,
    disadvantage:Number(!!o.disadvantage)},draw);
  if(!attack.passes)return {attack};
  const {sides,count,type}=p.info.effect.damage;
  const roll=Rolls.dice(draw,sides,count,0,attack.crit);
  const damage=harm(v,type,roll.sum,false,s.seats[o.target]?.focus,s);
  if(p.mode==='exp-toxic-spines'&&v.hp>0)
    s.spines.push({actor:o.actor,target:o.target,count:p.info.effect.delayed.damage.count});
  return {attack,roll,damage};
}
function onEnd(s,k,u,draw){
  const spines=s.spines.find(e=>e.target===k);
  if(!spines)return {};
  s.spines=s.spines.filter(e=>e!==spines);
  check(!s.seats[k]?.concentration&&!Object.values(s.seats).some(a=>a.concentration?.target===spines.actor));
  const roll=Rolls.dice(draw,4,spines.count);
  return {roll,damage:harm(u,'poison',roll.sum,false,s.seats[k]?.focus,s)};
}
function projectile(s,o,p,v){
  check(o.actor!==o.target&&integer(v.ac,1,100)&&o.attackApproved===true);
  if(p.mode==='exp-toxic-spines'){
    check(v.conditionImmunities?.includes('poisoned')&&!s.spines.some(e=>e.target===o.target));
  }else{
    check(o.noSecondaryTargets===true&&Object.entries(s.units).every(([k,x])=>
      k===o.actor||k===o.target||x.place!==v.place||x.dead));
  }
  return draw=>bolt(s,p,o,v,draw);
}
module.exports={luck,choose,drain,projectile,onEnd};
