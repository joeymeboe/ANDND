'use strict';
// TCE 108. A failed save arms a single d4 before resolving the damage.
// A concentration save against this hit can be the next saving throw.
const {cantrip}=require('../../spell-engine/cantrips.cjs');
const {check,save,hit,dice,Conditions}=require('../../dm-spell-instant.cjs');
const {visible}=require('../../spell-rulings/instant.cjs');
const id='mind-sliver',integer=Number.isSafeInteger;
function select(s,q,scene,a){
  const k=visible(s,q,scene,60);
  check(integer(s.turnNo)&&s.turnNo>=0&&integer(a.nextCasterTurn)&&a.nextCasterTurn>s.turnNo);
  return {ids:[k],cover:[0],positions:[s.units[q.actor].position,s.units[k].position],
    turn:s.turnNo,through:a.nextCasterTurn};
}
function apply(s,c,selection,effect,draw,scene){
  const [target]=selection.ids;
  const event={id:target,...save(s,target,'int',effect.dc,draw,scene,false)};
  if(!event.save.passes){
    s.effects.push({spell:id,caster:c.actor,target,rank:0,instance:c.instance,concentration:false,
      start:s.clock,until:null,through:selection.through});
    hit(s,event,{type:'psychic',...dice(draw,6,effect.damage.count)},draw,scene);
  }
  return [event];
}
function live(s,r){
  check(integer(r.through)&&integer(s.turnNo));
  return s.turnNo<=r.through;
}
// Spend only in a staged roll. A shallow defense view shares the staged
// effects array. An automatic failure without a roll draws no die.
function spend(s,target,draw){
  const rows=s.effects.filter(r=>r.spell===id&&r.target===target&&live(s,r)&&
    !r.suppressed&&Conditions.inTime(s,r));
  if(!rows.length)return 0;
  const value=dice(draw,4,1).sum;
  // Simultaneous copies affect the same next save, with one penalty.
  for(const r of rows)s.effects.splice(s.effects.indexOf(r),1);
  return value;
}
function clean(s){
  return {...s,effects:s.effects.filter(r=>r.spell!==id||live(s,r))};
}
const rule=cantrip({id,range:['point','feet',60],duration:['timed','round',1],components:'V',
  ability:'int',type:'psychic',sides:6,select,apply});
module.exports=Object.freeze({...rule,spend,clean});
