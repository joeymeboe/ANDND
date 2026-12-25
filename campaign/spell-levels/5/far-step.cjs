'use strict';
// XGE p. 155. A later use spends the bonus action, without casting again.
const {personal}=require('../../dm-spell-personal.cjs');
const {check,named,Conditions}=require('../../dm-spell-instant.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {measured,empty,placeAll}=require('../../spell-world/relocation.cjs');
const id='far-step',level=5;
function measure(s,actor,scene,proof){
  const u=s.units[actor],place=u.place,point=proof.position;
  check(u.hp>0&&!u.dead&&(u.width??1)===1&&proof.kind==='destination'&&proof.place===place&&
    proof.landAllowed===true&&proof.arrivalReviewed===true&&Number.isSafeInteger(s.turnSerial)&&
    s.turnSerial>=0&&s.turn.active===actor);
  measured(s,place,u.position);measured(s,place,point);
  check(distance(u.position,point)<=60&&empty(s,place,point)&&scene.knownPoint(actor,point)&&
    scene.cells.some(c=>key(c)===key(point))&&scene.ray(u.position,point)?.visible===true);
  return {actor,place,point:structuredClone(point),from:structuredClone(u.position),turn:s.turnSerial};
}
function move(s,m){
  s.units=placeAll(s,m.place,[{id:m.actor,position:m.point}]).units;
}
function apply(s,row,m){
  move(s,m);row.lastTurn=m.turn;
}
function repeat(s,e,scene){
  check(e.revision===s.revision&&e.id===id&&s.turn.active===e.actor&&s.turn.bonus&&
    !s.turn.prompt&&!s.pending&&!s.interrupt&&Conditions.traits(s,e.actor).canAct);
  const proof=named(s,e),data=measure(s,e.actor,scene,proof),out=structuredClone(s);
  const effect=out.effects.find(x=>x.instance===e.instance&&x.spell===id&&x.caster===e.actor&&
    x.rank===e.rank&&x.concentration&&!x.suppressed&&Conditions.inTime(s,x));
  check(effect&&data.turn>effect.lastTurn);
  move(out,data);effect.lastTurn=data.turn;out.turn.bonus=false;out.revision++;
  return out;
}
module.exports=Object.freeze({...personal({id,level,kind:'bonus',components:'V',seconds:60,
  time:'minute',measure,apply}),repeat});
