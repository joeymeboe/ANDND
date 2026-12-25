'use strict';
// XGE p. 160. Resolve the caster's cost before applying the other creature's
// benefit. Damage taken can exceed the caster's remaining current HP.
const {instant,visible}=require('../../spell-rulings/instant.cjs');
const {check}=require('../../spell-rulings/host.cjs');
const {dice,healTarget}=require('../../spell-engine/rolls.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {damageImmunities}=require('../../spell-engine/conditions.cjs');
const id='life-transference',level=3;
function inspect(s,q,scene){
  const target=visible(s,q,scene,30),u=s.units[q.actor];
  check(target!==q.actor&&u.hp>0&&Number.isSafeInteger(u.temp??0)&&(u.temp??0)>=0&&!damageImmunities(s,q.actor).includes('necrotic'));
  return {target};
}
function apply(s,c,{target},dc,draw){
  const event={id:c.actor},part={type:'necrotic',...dice(draw,8,c.rank+1)};
  damage(s,event,part,{unreduced:true},draw);
  check(event.delta.damage>=part.sum);
  const restored=healTarget(s,target,2*event.delta.damage);
  return {event,target,restored};
}
const handler=lookup=>instant({id,level,components:'VS',range:30,inspect,apply},lookup);
module.exports=Object.freeze({id,level,handler});
