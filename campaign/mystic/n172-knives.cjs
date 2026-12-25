'use strict';
const {check,integer,key,fields}=require('../rules-expansion/record.cjs');
const ua=require('../character-build/mystic/ua-class/index.cjs');
const {preview}=require('../character-build/mystic/ua-class/features.cjs');
const G=require('../spell-world/geometry.cjs'),E=require('./effects.cjs'),R=require('../spell-engine/rolls.cjs');
const order=ua.orders.find(x=>x.id==='soul-knife');
const knives=order.features.find(x=>x.id==='soul-knife'),hone=order.features.find(x=>x.id==='hone-the-blade');
function clear(u,p){
  return !p.equipment.shield&&!p.equipment.inventory.some(x=>x.equipped&&x.type!==p.equipment.armor)&&
    !u.shield&&!u.weapon&&!u.handsOccupied&&!u.strain;
}
function expire(s,o){
  for(const [k,a] of Object.entries(s.seats)){
    const u=s.units[k];
    if(a.parry&&(!u.hp||u.dead||u.incapacitated||o.kind==='start'&&o.actor===k)){
      u.ac-=a.parry;delete a.parry;
    }
    if(a.honed?.until<=s.clock)delete a.honed;
  }
}
function action(s,o,sheet,placement,timing){
  const k=o.actor,a=s.seats[k],u=s.units[k],p=sheet?.profile;
  check(o.verified===true&&o.kind==='knife'&&o.allowed===true&&sheet?.actor===k&&sheet.order==='soul-knife'&&
    p.features.includes(knives.id)&&clear(u,p)&&s.active===k&&!s.pending&&u.hp&&!u.dead&&!u.incapacitated);
  const keys=['actor','verified','kind','revision','mode','allowed','dice'];
  const {mode}=o;
  let paid=0,slot,run,details={};
  if(knives.options.includes(mode)){
    fields(o,keys,['event']);
    const grant=preview(p,knives,{choice:mode,bonusAction:true,incapacitated:false,manifested:!!a.knives,handsClear:true});
    slot='bonus';
    if(mode==='parry')check(!a.parry&&integer(u.ac,1,100));
    run=()=>{
      if(grant.manifested)a.knives=true;
      else delete a.knives;
      if(mode==='parry'){a.parry=grant.acBonus;u.ac+=a.parry}
      return grant;
    };
  }else if(mode===hone.id){
    fields(o,[...keys,'cost'],['event']);
    // Order spend, not a discipline. Unspecified timing needs an explicit
    // host rule. No default, no cost inferred from an attack or level.
    check(p.features.includes(hone.id)&&a.knives&&!a.honed&&hone.disciplineLimit===false&&
      ['action','bonus'].includes(timing));
    const grant=preview(p,hone,{cost:o.cost,remaining:a.psi},ua.levels[p.level-1]);
    slot=timing;paid=grant.cost;
    details={...grant,until:s.clock+60*grant.minutes};
    run=()=>{a.honed=details;return {orderSpent:{actor:k,id:hone.id,amount:paid},enhancement:details}};
  }else{
    fields(o,[...keys,'hand','target','targetApproved','clear','visible'],['event']);
    const v=s.units[o.target],off=mode==='off-hand';
    check(a.knives&&(mode==='attack'||off)&&['left','right'].includes(o.hand)&&
      (!off||a.knifeAttack?.serial===s.serial&&a.knifeAttack.hand!==o.hand)&&!u.blinded&&u.canSee!==false&&
      key(o.target)&&!s.seats[o.target]&&v?.side==='enemy'&&!v.invisible&&!v.native&&!v.controller&&
      !v.concentration&&!v.regrowth&&v.hp&&!v.dead&&integer(v.ac,1,100)&&integer(v.hp,1,v.maxHp)&&
      o.targetApproved===true&&o.visible===true&&o.clear===true&&v.place===u.place&&
      placement.footprint(s,k,5)?.creatures.includes(o.target)&&G.distance(u.position,v.position)===5&&
      E.allowedAttack(s,k,o.target)&&!Object.values(s.seats).some(b=>b.concentration?.target===k));
    slot=off?'bonus':'action';
    const ability=p.mods.dex>=p.mods.str?'dex':'str',mod=p.mods[ability];
    details={hand:o.hand,ability,attack:mod+p.proficiency+(a.honed?.attackBonus??0),
      damage:(off?Math.min(0,mod):mod)+(a.honed?.damageBonus??0),die:8,type:knives.damageType};
    run=draw=>{
      if(!off)a.knifeAttack={serial:s.serial,hand:o.hand};
      const attack=R.resolve({kind:'attack',dc:v.ac,mod:details.attack,...E.modifiers(s,'attack',k,o.target)},draw);
      if(!attack.passes)return {attack};
      const roll=R.dice(draw,details.die,1,details.damage,attack.crit);
      return {attack,roll,damage:E.harm(v,details.type,Math.max(0,roll.sum),false,undefined,s)};
    };
  }
  check(!a.used.includes(slot));
  const quote={actor:k,id:mode===hone.id?hone.id:knives.id,mode,timing:slot,paid,before:a.psi,after:a.psi-paid,
    replacing:null,recovery:false,knife:details};
  return {quote,apply(draw){a.used.push(slot);a.psi-=paid;return {quote,result:run(draw)}}};
}
module.exports={action,expire};
