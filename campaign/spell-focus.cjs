'use strict';
const Timing=require('../game/spell-timing.js');
const Conditions=require('./spell-engine/conditions.cjs');
const Roll=require('./spell-engine/rolls.cjs');
const {createHash}=require('node:crypto');
// Private host input after resolving each damage source. Saving throw modifiers
// and incapacitation come from the current sheet, never the phone command.
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spellcasting
function check(ok){if(!ok)throw Error('Invalid concentration event.')}
function current(s,actor){
  check(['hero','ally'].includes(actor)&&s.casters[actor]?.actor===actor);
  // Suppression temporarily turns off a benefit. It does not free the
  // caster to concentrate on a different spell without replacing this one.
  const rows=s.effects.filter(e=>e.caster===actor&&e.concentration&&Conditions.inTime(s,e));
  const pending=s.pending?.choice.actor===actor;
  const held=s.turn?.held?.[actor]?.cast;
  check(!(pending&&held)&&(!(pending||held)||rows.length===0));
  if(held)return {spell:held.choice.id,instance:held.instance,pending:false,held:true};
  if(pending)return {spell:s.pending.choice.id,instance:s.pending.choice.revision+1,pending:true};
  if(!rows.length)return null;
  const {instance,spell}=rows[0];
  check(rows.every(e=>e.instance===instance&&e.spell===spell));
  return {spell,instance,pending:false};
}
function release(s,actor){
  s.effects=s.effects.filter(e=>{
    if(e.caster!==actor||!e.concentration)return true;
    Conditions.detach(s,e);
    return false;
  });
  if(s.pending?.choice.actor===actor)s.pending=null;
  if(s.turn?.held?.[actor]?.cast)s.turn=Timing.loseFocus(s.turn,actor);
}
function stage(s,event,draw){
  const {revision,actor,instance,reason,damage,spendResistance=false}=event;
  const live=current(s,actor);
  check(!s.focusSave&&live&&revision===s.revision&&instance===live.instance&&
    ['damage','incapacitated','release'].includes(reason));
  const next=structuredClone(s),rolls=[];
  function roll(sides){
    const value=draw(sides,rolls.length);
    check(Number.isInteger(value)&&value>=1&&value<=sides);
    rolls.push({sides,value});
    return value;
  }
  let dc=null,total=null,ends=true;
  if(reason==='damage'){
    const unit=s.units[actor];
    check(Number.isSafeInteger(damage)&&damage>0&&Number.isSafeInteger(unit.conSave)&&unit.hp>0&&
      !Conditions.traits(s,actor).incapacitated&&typeof spendResistance==='boolean');
    const benefit=id=>s.effects.findLastIndex(e=>e.target===actor&&e.spell===id&&
      !e.suppressed&&Conditions.inTime(s,e));
    const resistance=spendResistance?benefit('resistance'):-1;
    check(!spendResistance||resistance>=0);
    dc=Math.max(10,Math.floor(damage/2));
    const {advantage,disadvantage}=unit.saveModifiers?.con??{};
    const bonus=benefit('bless')>=0?[4]:[];
    if(spendResistance)bonus.push(4);
    // A save penalty may consume a link. Remove the optional benefit from
    // the private copy first so a shifted array index cannot remove another.
    if(spendResistance)next.effects.splice(resistance,1);
    const save=Roll.forActor(next,actor,{kind:'save',dc,mod:unit.conSave+Number(Conditions.bonded(next,actor)),
      advantage:(advantage??0)+Conditions.saveAdvantage(s,actor,'con'),
      disadvantage:(disadvantage??0)+Number(Conditions.cursed(s,actor,'ability','con','saves')||
        Conditions.disease(s,actor)?.saveAbility==='con'||Conditions.exhaustion(s,actor)>=3),bonus,
      penalty:Conditions.penalty(next,actor,'concentration')},roll);
    total=save.total;
    ends=!save.passes;
  }else{
    check(damage===undefined&&!spendResistance);
    if(reason==='incapacitated')check(Conditions.traits(s,actor).incapacitated);
  }
  if(ends)release(next,actor);
  next.lastFocus={actor,instance,reason,dc,total,rolls,ended:!current(next,actor)};
  next.revision++;
  return next;
}
// Nested damage finishes all recipients before reconciling a roster.
function resolve(s,event,draw){
  return require('./spell-engine/links.cjs').reconcile(s,stage(s,event,draw));
}
// A pending decision belongs to one post-damage state. Keep all damage,
// source identities and modifiers private. No die is drawn on reopening.
function stamp(s){
  const {focusSave,...rest}=s;
  return createHash('sha256').update(JSON.stringify([rest,focusSave.actor,focusSave.instance,focusSave.damage],
    (_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
      Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)).digest('hex');
}
function canOffer(s,actor){
  return s.effects.some(e=>e.target===actor&&e.spell==='resistance'&&!e.suppressed&&Conditions.inTime(s,e));
}
function offer(s,actor,damage){
  check(!s.focusSave&&!s.interrupt&&!s.review&&!s.turn.prompt&&
    Number.isSafeInteger(damage)&&damage>0&&Number.isSafeInteger(s.units[actor]?.conSave)&&
    !Conditions.traits(s,actor).incapacitated&&canOffer(s,actor));
  const live=current(s,actor);
  check(live);
  const out={...s,focusSave:{actor,damage,instance:live.instance}};
  out.focusSave.stamp=stamp(out);
  return out;
}
function options(s){
  if(!s.focusSave)return [];
  const {actor}=s.focusSave;
  check(s.focusSave.stamp===stamp(s)&&canOffer(s,actor));
  return [true,false].map(spendResistance=>({kind:'resistance',actor,revision:s.revision,spendResistance}));
}
function respond(s,command,draw){
  check(options(s).some(e=>require('node:util').isDeepStrictEqual(command,e)));
  const {focusSave,...before}=s;
  const {actor,instance,damage}=focusSave;
  const out=resolve(before,{actor,instance,revision:s.revision,reason:'damage',damage,
    spendResistance:command.spendResistance},draw);
  if(out.lastDamage?.focus?.pending)out.lastDamage.focus=structuredClone(out.lastFocus);
  return out;
}
module.exports={current,release,stage,resolve,canOffer,offer,options,respond};
