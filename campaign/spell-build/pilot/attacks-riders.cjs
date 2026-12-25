'use strict';
// The host supplies monotonic turn numbers, including the next turn of
// this particular caster. A wall-clock round is not a substitute.
const {check}=require('../../spell-rulings/host.cjs');
const C=require('../../spell-engine/conditions.cjs');
const timed=new Set(['chill-touch','ray-of-frost','guiding-bolt','ray-of-sickness']);
function inWindow(s,r){
  check(Number.isSafeInteger(s.turnNo)&&Number.isSafeInteger(r.through));
  return s.turnNo<=r.through;
}
function active(s,r,spell,target){
  return r.spell===spell&&r.target===target&&!r.suppressed&&C.inTime(s,r)&&inWindow(s,r);
}
function attach(s,c,target,nextTurn){
  check(timed.has(c.id)&&Number.isSafeInteger(s.turnNo)&&s.turnNo>=0&&
    Number.isSafeInteger(nextTurn)&&nextTurn>s.turnNo);
  const r={spell:c.id,rank:c.rank,caster:c.actor,target,instance:c.instance,
    concentration:false,start:s.clock,until:null,through:nextTurn};
  if(c.id==='chill-touch'){
    r.blockBefore=nextTurn;
    r.undead=s.units[target].type==='undead';
    if(!r.undead)r.through--;
  }
  if(c.id==='ray-of-frost')r.through--;
  if(c.id==='ray-of-sickness'){
    if(C.immunities(s,target).has('poisoned')||C.prevents(s,target,'poisoned',true))return false;
    r.condition='poisoned';
    r.conditionId=c.id+'-'+c.instance+'-'+target;
    check(!s.effects.some(x=>x.target===target&&x.conditionId===r.conditionId)&&
      !s.units[target].conditions?.some(x=>x.id===r.conditionId));
  }
  s.effects.push(r);
  return true;
}
function modifiers(s,actor,target){
  return {
    advantage:Number(s.effects.some(r=>active(s,r,'guiding-bolt',target))),
    disadvantage:Number(s.effects.some(r=>active(s,r,'chill-touch',actor)&&r.undead&&r.caster===target))
  };
}
// Consume on a real roll, even where another source cancels advantage.
// Splice in place for staged rolls sharing the authoritative effect list.
function spend(s,target){
  for(let i=s.effects.length-1;i>=0;i--)
    if(active(s,s.effects[i],'guiding-bolt',target))s.effects.splice(i,1);
}
function healingBlocked(s,target){
  return s.effects.some(r=>active(s,r,'chill-touch',target)&&s.turnNo<r.blockBefore);
}
function speed(s,target,feet){
  check(Number.isFinite(feet)&&feet>=0);
  return Math.max(0,feet-(s.effects.some(r=>active(s,r,'ray-of-frost',target))?10:0));
}
function clean(s){
  s.effects=s.effects.filter(r=>!timed.has(r.spell)||inWindow(s,r));
  return s;
}
module.exports=Object.freeze({timed:id=>timed.has(id),attach,modifiers,spend,healingBlocked,speed,clean});
