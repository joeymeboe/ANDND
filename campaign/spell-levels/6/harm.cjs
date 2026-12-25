'use strict';
// 2014 PHB p. 249. A disease, removable without restoring lost current
// hit points. The common clock and condition reader own the removal calls.
const {instant,visible}=require('../../spell-rulings/instant.cjs');
const {check}=require('../../spell-rulings/host.cjs');
const {immunities}=require('../../spell-engine/conditions.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const life=require('../4/aura-of-life.cjs');
const purity=require('../4/aura-of-purity.cjs');
const circle=require('../5/circle-of-power.cjs');
const id='harm',level=6;
function inspect(s,q,scene){
  const target=visible(s,q,scene,60),u=s.units[target];
  check(u.hp>0&&Number.isSafeInteger(s.clock+3600)&&Array.isArray(u.conditions));
  const immune=immunities(s,target).has('disease')||purity.prevents(s,scene,target,'disease');
  const protectedMax=life.prevents(s,scene,target,'maximum-hp-loss');
  if(!immune){
    const temp=u.temp??0,maximum=u.vulnerable?.includes('necrotic')?168:84;
    // A result dropping the maximum below 1 needs separate adjudication.
    check(Number.isSafeInteger(temp)&&temp>=0&&(protectedMax||Math.min(u.hp+temp-1,maximum)<u.maxHp)&&
      Number.isSafeInteger(u.saves?.con)&&!u.conditions.some(row=>row.spell===id||row.kind==='maximum-hp-loss')&&
      !Object.values(s.feastBenefits??{}).some(r=>r.target===target));
  }
  return {target,immune,protectedMax,circle:circle.advantage(s,scene,target,true)};
}
function apply(s,c,{target,immune,protectedMax},dc,draw,auraScene){
  if(immune)return {immune:true};
  const {save:test,negated}=circle.save(s,auraScene,target,{key:'con',dc,cover:0,magical:true,half:true,causes:[]},draw);
  const u=s.units[target],event={id:target};
  const part={type:'necrotic',...dice(draw,6,14)};
  if(negated)return {test,event,negated};
  damage(s,event,part,{savedHalf:test.passes,floor:1,auraScene},draw);
  check(u.hp>=1);
  if(!test.passes&&!protectedMax&&event.delta.damage){
    check(event.delta.damage<=u.maxHp-1);
    const loss=event.delta.damage;
    u.maxHp-=loss;u.hp=Math.min(u.hp,u.maxHp);
    u.conditions.push({kind:'disease',spell:id,id:'harm-'+c.instance,loss,until:s.clock+3600});
  }
  return {test,event};
}
function cure(u,selected){
  for(const row of u.conditions??[]){
    if(row.kind!=='disease'||row.spell!==id||(selected!==undefined&&selected!==row.id))continue;
    check(Number.isSafeInteger(row.loss)&&row.loss>0&&Number.isSafeInteger(u.maxHp+row.loss));
    u.maxHp+=row.loss;
    u.conditions=u.conditions.filter(c=>c!==row);
  }
}
function expire(s){
  for(const u of Object.values(s.units))for(const row of u.conditions??[])
    if(row.spell===id&&row.kind==='disease'&&row.until<=s.clock)cure(u,row.id);
}
const handler=lookup=>instant({id,level,components:'VS',range:60,save:true,inspect,apply},lookup);
module.exports=Object.freeze({id,level,handler,cure,expire});
