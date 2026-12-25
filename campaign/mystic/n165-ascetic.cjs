'use strict';
// Desktop-only companion to the native N61/N89 Ascetic. No grant is
// inferred from an actor label, a quoted cost or an unequipped item.
const {check,fields,integer,key}=require('../rules-expansion/record.cjs');
const native=require('../mystic10/n61-resonance.cjs');
const rolls=require('../spell-engine/rolls.cjs');
const {distance}=require('../spell-world/geometry.cjs');
const effects=require('./effects.cjs');
const gear={spear:'piercing',mace:'bludgeoning'};
function actor(sheet){
  const p=sheet.profile;
  check(sheet.order==='ascetic'&&p.actor===sheet.actor&&p.order===sheet.order&&
    sheet.learning.origins.some(v=>v.id==='brute-force'&&v.via==='fixed'));
  return {cls:'mystic',subclass:p.order,level:p.level,scores:p.scores,
    kit:p.equipment.armor?'armored':'unarmored'};
}
function payment(a,sheet,receipt){
  const spend=receipt.result?.psiSpent;
  if(!spend||sheet?.order!=='ascetic'||sheet.level<3)return;
  const record=actor(sheet);
  check(spend.actor===sheet.actor&&spend.amount===receipt.quote.paid&&
    receipt.quote.before-a.psi===spend.amount&&sheet.profile.orderBenefits.resonanceCap===7);
  const before=native.current(record,a);
  native.spend(record,a,spend.amount);
  receipt.result.resonance={before,after:a.resonance};
}
function profile(sheet,u,mode){
  const p=sheet.profile,record=actor(sheet),gearRow=p.equipment;
  const unarmed=mode==='unarmed',grant=p.orderBenefits.unarmed;
  check(grant?.bonus===true&&grant.die===native.die(record)&&!u.armor&&!u.shield&&!u.strain);
  if(!unarmed)check(Object.hasOwn(gear,mode)&&gearRow.mode==='kit'&&
    gearRow.inventory.some(row=>row.type===mode&&row.owner===sheet.actor&&row.equipped&&row.quantity>0));
  const base={id:mode,kind:'melee',proficient:true,die:unarmed?1:6};
  const row=native.weapon(record,{mods:p.mods,mystic:p,shield:gearRow.shield,proficiency:p.proficiency},base,{strain:0});
  check(row&&row.bonus===grant.attack&&row.damage===grant.damageModifier&&row.ability===grant.ability);
  return {ability:row.ability,attack:row.bonus,modifier:row.damage,die:row.die,
    types:unarmed?[...grant.types]:[gear[mode]]};
}
function strike(s,o,sheet,placement){
  fields(o,['verified','kind','actor','revision','allowed','target','targetApproved','visible','clear',
    'inReach','mode','type','timing','dice'],['event']);
  const k=o.actor,a=s.seats[k],u=s.units[k],id=o.target,t=s.units[id];
  check(sheet?.actor===k&&o.kind==='ascetic-strike'&&o.verified===true&&o.allowed===true&&
    s.active===k&&!s.pending&&a&&u.hp&&!u.dead&&!u.incapacitated&&!u.blinded&&u.canSee!==false&&
    key(id)&&id!==k&&Object.hasOwn(s.units,id)&&!s.seats[id]&&!t.controller&&t.side==='enemy'&&
    integer(t.ac,1,100)&&integer(t.maxHp,1,1000000)&&integer(t.hp,1,t.maxHp)&&!t.dead&&
    !t.concentration&&!t.nonmagicalResist?.length&&integer(t.temp??0,0,1000000)&&
    !t.native&&!t.regrowth&&!t.invisible&&t.place===u.place&&o.clear===true&&o.visible===true&&
    o.inReach===true&&o.targetApproved===true&&placement?.footprint(s,k,5)?.creatures.includes(id)&&
    distance(u.position,t.position)===5&&effects.allowedAttack(s,k,id)&&
    !Object.values(s.seats).some(b=>b.concentration?.target===k));
  const {mode,type,timing}=o,fist=mode==='unarmed';
  check(key(mode)&&!a.used.includes(timing)&&(timing==='action'||timing==='bonus'&&fist&&
    a.used.includes('action')&&a.fistTurn===s.serial));
  const row=profile(sheet,u,mode);
  check(row.types.includes(type));
  const stacks=fist?native.current(actor(sheet),a):0;
  const strike={...row,type,stacks,extraDice:a.brute??0};
  const quote={actor:k,id:'exp-psionic-fists',mode,target:id,timing,paid:0,asPsi:0,before:a.psi,
    after:a.psi,recovery:false,replacing:null,strike};
  return {quote,apply(draw){
    a.used.push(timing);
    if(timing==='action')a.fistTurn=s.serial;
    const attack=rolls.resolve({kind:'attack',dc:t.ac,mod:row.attack,...effects.modifiers(s,'attack',k,id)},draw);
    const result={attack};
    if(attack.passes){
      const crit=attack.crit;
      const base=rolls.dice(draw,row.die,1,row.modifier,crit);
      const extra=a.brute?rolls.dice(draw,6,a.brute,0,crit):null;
      delete a.brute;
      result.base=base;
      if(extra)result.brute=extra;
      if(stacks){
        delete a.resonance;
        result.resonance={stacks,healed:rolls.healTarget(s,k,stacks)};
      }
      result.damage=effects.harm(t,type,Math.max(0,base.sum+(extra?.sum??0)+stacks),false,undefined,s);
    }
    return {quote,result};
  }};
}
module.exports={payment,profile,strike};
