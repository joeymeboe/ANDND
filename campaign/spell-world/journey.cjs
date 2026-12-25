'use strict';
// Only the scenario host may supply approved endpoints and ordered anchors.
// A blocked transfer consumes the cast. An incomplete survey never commits.
const {subject,check,valid}=require('../spell-rulings/host.cjs');
const {placeAll,location,measured}=require('./relocation.cjs');
const {distance,key}=require('./geometry.cjs');
const sanctum=require('../spell-levels/4/mordenkainens-private-sanctum.cjs');
const ban=require('../spell-levels/6/forbiddance.cjs');
function free(s,id){
  const u=subject(s,id);
  return !u.carriedBy&&!u.wornBy&&!u.heldBy&&!Object.values(s.units).some(t=>
    t.wornBy===id||t.carriedBy===id||t.heldBy===id);
}
function unchanged(s,from){
  for(const {id,place,position,instance} of from){
    const u=subject(s,id);
    check((u.instance??null)===instance&&u.place===place&&key(u.position)===key(position)&&
      (u.width??1)===1&&u.occupies!==false&&free(s,id));
  }
}
function party(s,q,onlyCreatures=true){
  const ids=q.targets,place=subject(s,q.actor).place;
  check(ids.length>=1&&ids.length<=9&&new Set(ids).size===ids.length&&
    !s.travelPending&&!s.pendingFall&&!s.pendingContacts&&!s.spellPath&&!s.focusSave);
  const object=!onlyCreatures&&ids.length===1&&subject(s,ids[0]).kind==='object';
  check(object||ids[0]===q.actor);
  return ids.map(id=>{
    const u=subject(s,id);
    check(!u.dead&&!u.destroyed&&u.place===place&&(u.width??1)===1&&u.occupies!==false&&
      free(s,id));
    if(object)check(u.unattended===true&&Array.isArray(u.feet)&&u.feet.length===3&&
      u.feet.every(n=>Number.isFinite(n)&&n>0&&n<=10));
    else check(u.kind!=='object'&&u.hp>0&&(id===q.actor||u.willing===true));
    return {id,place,position:measured(s,place,u.position),instance:u.instance??null};
  });
}
function destination(s,endpoint){
  const {place,position}=endpoint,site=location(s,place);
  check(valid(site.plane));
  return {place,position:measured(s,place,position),plane:site.plane};
}
function arrive(s,from,to,order){
  unchanged(s,from);
  const goal=destination(s,to);
  check(Array.isArray(order)&&order.length===from.length&&new Set(order.map(key)).size===order.length);
  let barred=false;
  const anchors=from.map(({id,place,position},i)=>{
    const p=measured(s,goal.place,order[i]);
    check(location(s,place).plane===goal.plane&&distance(p,goal.position)<=5);
    // Same-plane displacement is not a gate or a planar crossing.
    if(!ban.permits(s,goal.place,p,'teleport')||(place===goal.place?
      sanctum.blocks(s,place,'teleport',p,position):
      sanctum.blocks(s,place,'teleport',position)||sanctum.blocks(s,goal.place,'teleport',p)))barred=true;
    return {id,position:p};
  });
  if(!barred)s.units=placeAll(s,goal.place,anchors).units;
  return !barred;
}
module.exports={party,destination,arrive,unchanged};

