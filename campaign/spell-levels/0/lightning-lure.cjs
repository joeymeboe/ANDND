// TCE p. 107. Roll the save first, then resolve the approved straight
// pull. Damage depends on the actual final separation, even for zero feet.
'use strict';
const {cantrip}=require('../../spell-engine/cantrips.cjs');
const {check,dice,hit,save}=require('../../dm-spell-instant.cjs');
const {visible}=require('../../spell-rulings/instant.cjs');
const {lane,laneReady,force}=require('../../spell-rulings/bursts.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const id='lightning-lure';
function move(s,k,path){
  force(s,{moves:[{id:k,path}]},[{id:k,test:{passes:false}}]);
  return s.units[k].position;
}
function select(s,q,scene,a){
  const k=visible(s,q,scene,15),u=s.units[k],caster=s.units[q.actor];
  const from=u.position,origin=caster.position,feet=distance(origin,from);
  check(a.complete===true&&[0,5,10].includes(a.pull)&&Number.isSafeInteger(s.turnNo)&&
    (u.width??1)===1&&(caster.width??1)===1&&!s.travelPending&&!s.focusSave);
  laneReady(s,a);
  const path=lane(s,a,k,p=>distance(origin,p),a.pull/5,-1);
  check(path.length===a.pull/5);
  for(const [i,cell] of path.entries()){
    // A shorter distance alone is insufficient. Reject a kink or side step.
    check((cell.z??0)===(from.z??0)&&(from.z??0)===(origin.z??0)&&
      ['q','r'].every(axis=>(cell[axis]-from[axis])*feet===(origin[axis]-from[axis])*5*(i+1)));
  }
  const carried=[];
  for(const [name,t] of Object.entries(s.units)){
    if(t.kind!=='object')continue;
    const owners=[t.wornBy,t.heldBy,t.carriedBy].filter(Boolean);
    if(!owners.includes(k))continue;
    check(new Set(owners).size===1&&t.place===a.place&&t.occupies===false&&key(t.position)===key(from));
    carried.push(name);
  }
  // Measure the failed-save branch without changing state or drawing.
  // Rebinding catches a newly blocked or vacated lane even on a pass.
  const arrival=move(structuredClone(s),k,path);
  return {ids:[k],cover:[0],positions:[origin,from],path,arrival,carried,turn:s.turnNo,
    hp:u.hp,modifier:u.saves.str};
}
function apply(s,c,selection,effect,draw,scene){
  const [k]=selection.ids,[origin,from]=selection.positions;
  const event={id:k,...save(s,k,'str',effect.dc,draw,scene,false)};
  if(event.save.passes)return [event];
  const to=move(s,k,selection.path);
  check(key(to)===key(selection.arrival));
  event.pulled=distance(from,to);
  for(const name of selection.carried)s.units[name].position={...to};
  if(distance(origin,to)<=5){
    const moved=new Set([k,...selection.carried]);
    const frame={...scene,entities:scene.entities.map(e=>moved.has(e.id)?{...e,position:to}:e)};
    hit(s,event,{type:'lightning',...dice(draw,effect.damage.sides,effect.damage.count)},draw,frame);
  }
  return [event];
}
module.exports=cantrip({id,range:['radius','feet',15],components:'V',ability:'str',
  type:'lightning',sides:8,select,apply});
