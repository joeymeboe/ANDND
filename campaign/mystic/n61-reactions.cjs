'use strict';
// Only the host may settle the reaction window. Never turn an eligible
// bystander into a volunteer. Restrict attacks to one plain weapon strike.
const {check,integer}=require('../rules-expansion/record.cjs');
const {distance}=require('../spell-world/geometry.cjs');
const R=require('../spell-engine/rolls.cjs');
const same=require('node:util').isDeepStrictEqual;
function pay(s,id,choice){
  const u=s.units[id];
  check(choice.ready===true&&u.hp>0&&!u.incapacitated&&!u.conditions?.length);
  if(id===s.owner){check(s.reaction);s.reaction=false}
  else{
    // A fresh serial is supplied only after that unit's own next start.
    check(integer(choice.start,0,10000)&&choice.start>(u.spentReaction??-1)&&choice.startApproved===true);
    u.spentReaction=choice.start;
  }
}
function strike(s,id,k,c,draw,advantage){
  const v=s.units[k];
  check(v?.hp>0&&v.side!==s.units[id].side&&c.singlePlainMelee===true&&
    distance(v.position,s.units[id].position)===5&&v.ac===c.ac&&
    integer(c.sides,2,12)&&integer(c.flat,-5,20)&&typeof c.type==='string');
  const roll=R.resolve({kind:'attack',dc:v.ac,mod:c.mod,advantage:Number(advantage)},draw);
  if(!roll.passes)return {id,target:k,roll};
  const dice=R.dice(draw,c.sides,1,c.flat,roll.crit);
  const hit=R.damage(v,[{type:c.type,sum:dice.sum}]);check(!hit.death);
  v.hp=hit.afterHP;v.temp=hit.afterTemp;
  return {id,target:k,roll,dice,hit};
}
function command(s,ids,row,event,draw,apply,modes){
  const [move,attack]=row.effect.allies.grants,[sight]=row.effect.enemies.grants;
  check(!s.buffs.length&&modes.get(move).effect.optionalReaction==='move-half-speed'&&
    modes.get(attack).effect.optionalReaction==='attack-action'&&modes.get(sight).duration==='next-turn-start');
  const allies=ids.filter(id=>s.units[id].side==='ally'),enemies=ids.filter(id=>!allies.includes(id));
  check(event.reactionsApproved===true&&same(event.responses.map(c=>c.id),allies)&&enemies.length);
  const marks=enemies.map(id=>apply(s,id,sight,modes.get(sight).duration,row.id));
  let strikes=0,moves=0;
  const reactions=event.responses.map(c=>{
    if(c.kind==='decline')return {id:c.id,declined:true};
    pay(s,c.id,c);
    if(c.kind==='attack'){
      check(c.chosenBy===s.owner&&enemies.includes(c.target)&&++strikes<=modes.get(attack).target.max);
      return strike(s,c.id,c.target,c,draw,true);
    }
    check(c.kind==='move'&&c.chosenBy===s.owner&&c.clear===true&&++moves<=modes.get(move).target.max&&
      integer(c.speed,5,300)&&[c.to.q,c.to.r,c.to.z].every(Number.isSafeInteger));
    const u=s.units[c.id],feet=distance(u.position,c.to);
    check(feet>0&&feet<=Math.floor(c.speed/2)&&!Object.values(s.units).some(t=>!distance(t.position,c.to)));
    u.position=structuredClone(c.to);
    return {id:c.id,feet};
  });
  return {marks,reactions};
}
function riot(s,ids,row,draw,dc,apply,modes){
  check(!s.buffs.length);
  const power=modes.get(row.effect.grants[0]),e=power.effect;
  const saves=ids.map(id=>{
    const v=s.units[id];
    check(Array.isArray(v.conditionImmune));
    if(v.conditionImmune.includes(e.autoSaveIfImmune))return {id,immune:true};
    const save=R.resolve({kind:'save',mod:v.saves[e.save],dc},draw);
    if(!save.passes)apply(s,id,power.id,power.duration,row.id);
    return {id,save};
  });
  return {saves};
}
function respond(s,o,draw,modes){
  const k=o.target,p=modes.get('punishing-fury');
  check(o.meleeConfirmed===true&&o.reactionsApproved===true&&s.buffs.some(b=>b.mode===p.id&&b.target===k)&&
    s.buffs.every(b=>b.mode===p.id)&&integer(o.serial,1,10000)&&o.serial===(s.lastRiot??0)+1);
  const ids=Object.keys(s.units).filter(id=>s.units[id].hp&&id!==k&&
    distance(s.units[k].position,s.units[id].position)<=p.effect.grant.within);
  check(same(ids,o.responses.map(c=>c.id)));
  s.lastRiot=o.serial;
  const reactions=o.responses.map(c=>{
    if(c.kind==='decline')return {id:c.id,declined:true};
    check(c.kind==='attack'&&!s.buffs.some(b=>b.target===c.id)); // No recursive chain.
    pay(s,c.id,c);return strike(s,c.id,k,c,draw,false);
  });
  return {reactions};
}
module.exports={command,riot,respond};
