'use strict';
// PHB 260. The host chooses a reviewed visible landing in the same place.
// The grant determines whether this is a class bonus action or an award.
const {isDeepStrictEqual:equal}=require('node:util');
const {named,check}=require('../../dm-spell-instant.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {measured,empty,placeAll}=require('../../spell-world/relocation.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const id='misty-step',level=2;
function spec(row){
  check(row.id===id&&row.level===level&&equal(row.components,['V'])&&
    equal(row.range,['point','self',null])&&equal(row.casting,[[1,'bonus']])&&
    equal(row.duration,[['instant',null,null]])&&!row.tags.includes('concentration'));
  return {local:true,component:{verbal:true,somatic:false},target:{kind:'local'},focus:false,seconds:0};
}
function measure(s,q,scene){
  const a=named(s,q),u=s.units[q.actor],place=u.place,to=a.position;
  check(q.id===id&&q.targets.length===0&&!['point','condition','ready'].some(k=>Object.hasOwn(q,k))&&
    Number.isSafeInteger(q.rank)&&q.rank>=level&&q.rank<=7&&s.turn.active===q.actor&&
    scene.revision===s.revision&&u.hp>0&&!u.dead&&(u.width??1)===1&&
    a.kind==='destination'&&a.place===place&&a.landAllowed===true&&a.arrivalReviewed===true);
  measured(s,place,u.position);measured(s,place,to);
  check(distance(u.position,to)<=30&&empty(s,place,to)&&scene.knownPoint(q.actor,to)&&
    scene.cells.some(c=>key(c)===key(to))&&scene.ray(u.position,to)?.visible===true);
  const result={ids:[],actor:q.actor,place,from:structuredClone(u.position),position:structuredClone(to),stamp:a.stamp};
  return {result,arrivals:[{id:q.actor,position:to}]};
}
function bind(s,q,scene,components,grant,debit){
  check(q.revision===s.revision&&grant.id===id&&q.rank===grant.rank&&debit.pool===grant.pool);
  const {result,arrivals}=measure(s,q,scene);
  placeAll(s,result.place,arrivals);
  return {result};
}
function finish(before,after,scene,result){
  const cast=completed(before,after);
  check(cast?.id===id&&!after.last.local&&equal(before.units,after.units));
  const fresh=measure(before,after.last.choice,scene);
  check(equal(fresh.result,result));
  const next=placeAll(after,result.place,fresh.arrivals);
  next.last.local={id,instance:cast.instance};
  return next;
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
