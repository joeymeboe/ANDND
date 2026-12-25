// Ordered draw API shared by ordinary 2014 attacks, checks and saves.
// Host supplies effective defenses, sense modifiers and approved bonus dice.
'use strict';
const Duration=require('../spell-build/integration/durations-events.cjs');
const Combat=require('../spell-build/integration/combat-hooks.cjs');
function check(ok){if(!ok)throw Error('Invalid spell roll.')}
const integer=Number.isSafeInteger;
function dice(draw,sides,count,flat=0,crit=false){
  check(integer(sides)&&sides>=2&&integer(count)&&count>=0&&count<=1000&&integer(flat)&&typeof crit==='boolean');
  const values=Array.from({length:count*(crit?2:1)},()=>{
    const n=draw(sides);check(integer(n)&&n>=1&&n<=sides);
    return n;
  });
  return {values,sum:values.reduce((a,b)=>a+b,flat)};
}
// A flat addition belongs to a particular reviewed damage formula. Reject
// any other declaration, including a missing constant on this spell.
function damageFlat(id,rank,d){
  if(id!=='disintegrate'){
    check(!Object.hasOwn(d,'flat'));
    return 0;
  }
  check((rank===6||rank===7)&&d.type==='force'&&d.sides===6&&
    d.count===(rank===6?10:13)&&d.flat===40);
  return d.flat;
}
function resolve(spec,draw){
  const {kind,mod,dc,advantage=0,disadvantage=0,bonus=[]}=spec;
  if(kind==='automatic'){
    check(spec.requiresConsent===true&&typeof spec.willing==='boolean');
    return {passes:spec.willing,die:[]};
  }
  check(['check','attack','save'].includes(kind)&&integer(dc)&&integer(mod));
  check([advantage,disadvantage].every(n=>integer(n)&&n>=0));
  const mode=Number(advantage>0)-Number(disadvantage>0);
  const die=dice(draw,20,mode?2:1).values;
  const kept=mode===1?Math.max(...die):Math.min(...die);
  const extra=bonus.map(sides=>dice(draw,sides,1).sum);
  const penalty=spec.penalty?.(draw)??0;
  check(integer(penalty)&&penalty>=0);
  return score(kind,die,kept,extra,mod,dc,penalty);
}
function score(kind,die,kept,extra,mod,dc,penalty){
  const total=extra.reduce((a,b)=>a+b,kept+mod)-penalty;
  const attack=kind==='attack',crit=attack&&kept===20;
  return {die,kept,extra,mod,dc,total,crit,passes:crit||(!(attack&&kept===1)&&total>=dc),
    ...(penalty?{penalty}:{})};
}
// Only an ordinary, still suspended success can be reopened. The original
// advantage choice and every bonus or penalty have already been rolled.
function lowerSuccess(kind,prior,reroll){
  const {die,kept,extra,mod,dc,penalty=0}=prior;
  const d20=n=>integer(n)&&n>=1&&n<=20;
  check(['attack','check','save'].includes(kind)&&!prior.automatic&&
    Array.isArray(die)&&[1,2].includes(die.length)&&die.every(d20)&&die.includes(kept)&&
    Array.isArray(extra)&&extra.every(n=>integer(n)&&n>0)&&integer(mod)&&integer(dc)&&
    integer(penalty)&&penalty>=0);
  const original=score(kind,die,kept,extra,mod,dc,penalty);
  check(prior.passes===true&&original.passes&&original.total===prior.total&&original.crit===prior.crit);
  if(reroll===undefined)return original;
  check(d20(reroll));
  return score(kind,[...die,reroll],Math.min(kept,reroll),extra,mod,dc,penalty);
}
// Invoke on the staged effects array, only for an actual d20 roll. Spend
// the benefit even when another source duplicates or cancels advantage.
function withBarbs(s,actor,roll){
  const row=s.effects.find(r=>r.spell==='silvery-barbs'&&r.target===actor&&!r.suppressed&&
    require('./conditions.cjs').inTime(s,r));
  const result=roll(Number(!!row));
  if(row){
    const i=s.effects.indexOf(row);
    check(i>=0);
    s.effects.splice(i,1);
  }
  return result;
}
// A miss still spends an attack modifier. Never consume it when collecting a
// preview, validating a profile, or applying damage without an attack roll.
function attackRoll(s,actor,target,weapon,spec,draw,independent=false){
  const riders=require('../spell-build/pilot/attacks-riders.cjs');
  const mods=riders.modifiers(s,actor,target);
  const duration=Duration.modifiers(s,actor,target);
  const used=s.effects.filter(e=>{
    if(e.target!==actor||e.suppressed||!(e.spell==='vicious-mockery'||weapon&&e.spell==='frostbite'))return false;
    check(integer(s.turnNo)&&integer(e.through));
    return require('./conditions.cjs').inTime(s,e)&&s.turnNo<=e.through;
  });
  const roll={...spec,advantage:(spec.advantage??0)+mods.advantage+duration.advantage,
    disadvantage:(spec.disadvantage??0)+mods.disadvantage+duration.disadvantage+Number(used.length>0)+Combat.duelPenalty(s,actor,target)};
  if(independent)roll.penalty=Combat.bane(s,actor,'attack',roll.penalty);
  const result=independent?resolve(roll,draw):forActor(s,actor,roll,draw);
  riders.spend(s,target);
  Duration.spend(s,actor,target);
  for(const row of used){
    const i=s.effects.indexOf(row);
    check(i>=0);
    s.effects.splice(i,1);
  }
  return result;
}
function forActor(s,actor,spec,draw){
  if(spec.kind==='automatic')return resolve(spec,draw);
  return withBarbs(s,actor,bonus=>resolve({...spec,penalty:Combat.bane(s,actor,spec.kind,spec.penalty),advantage:(spec.advantage??0)+bonus,
    disadvantage:(spec.disadvantage??0)+Number(!!s.resurrectionStrain?.[actor])},draw));
}
// Damage parts are already rolled, shared by all creatures affected at once.
// Group like types before rounding and never stack multiple resistances.
function damage(unit,parts,{savedHalf=false,crit=false,floor}={},extra=null){
  const totals=new Map();
  for(const {type,sum} of parts){
    check(typeof type==='string'&&type.length&&integer(sum));
    totals.set(type,(totals.get(type)||0)+sum);
  }
  const entries=[];
  for(const [type,raw] of totals){
    const afterSave=Math.floor(Math.max(0,raw)/(savedHalf?2:1));
    const bonus=extra?.type===type?extra.sum:0;
    check(integer(bonus)&&bonus>=0);
    const subtotal=afterSave+bonus;
    const half=unit.resist?.includes(type)?Math.floor(subtotal/2):subtotal;
    const value=unit.immune?.includes(type)?0:half*(unit.vulnerable?.includes(type)?2:1);
    entries.push({type,raw,afterSave,...(bonus?{bonus}:{}),value});
  }
  const {hp,temp=0,maxHp}=unit;
  if(floor!==undefined){
    check(floor===1&&hp>=floor&&entries.length===1&&entries[0].type==='necrotic');
    entries[0].value=Math.min(entries[0].value,hp-floor+temp);
  }
  const damage=entries.reduce((n,e)=>n+e.value,0);
  check([hp,temp,maxHp,damage].every(n=>integer(n)&&n>=0)&&hp<=maxHp&&maxHp>0);
  const afterTemp=Math.max(0,temp-damage),loss=Math.max(0,damage-temp);
  const afterHP=Math.max(0,hp-loss);
  const death=damage>0&&loss-hp>=maxHp;
  const failures=!hp&&damage>0&&!death?(crit?2:1):0;
  return {entries,damage,afterTemp,afterHP,death,failures};
}
// Readers with a state and actor must check the healing lock separately
// for each beneficiary, including the other end of a tether.
function healTarget(s,id,hp){
  if(s.effects?.some(r=>r.spell==='chill-touch')&&
    require('../spell-build/pilot/attacks-riders.cjs').healingBlocked(s,id))return 0;
  return heal(s.units[id],hp);
}
function heal(unit,hp){
  check(integer(hp)&&integer(unit.hp)&&integer(unit.maxHp));
  if(unit.dead||unit.noHealing)return 0;
  const before=unit.hp;
  unit.hp=Math.min(unit.maxHp,unit.hp+Math.max(0,hp));
  if(unit.hp>0&&unit.deathSaves)unit.deathSaves={success:0,failure:0};
  return unit.hp-before;
}
module.exports={resolve,attackRoll,forActor,withBarbs,lowerSuccess,dice,damage,damageFlat,heal,healTarget};
