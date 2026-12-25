'use strict';
// PHB 264. Call the crossing guard before resolving any attack, effect,
// transfer or physical interaction that may pass through an intact globe.
const {handler,follow,anchor,check,valid,integer,coords,World,Conditions,frame,unit,step,shift,key,
  distance,save,ray}=require('../../dm-spell-containment.cjs');
const {begin}=require('../../spell-rulings/host.cjs');
const {refresh}=require('../../spell-world/stride.cjs');
const id='otilukes-resilient-sphere';
function enclosed(s,k){
  return s.effects.find(t=>t.spell===id&&t.anchor&&t.target===k&&
    t.concentration&&!t.suppressed&&Conditions.inTime(s,t))??null;
}
// null stands for the exterior (including environmental damage). The
// enclosing sphere is a different target from the creature or object inside.
function crosses(s,from,to){
  for(const k of [from,to])check(k===null||valid(k)&&Object.hasOwn(s.units,k));
  return enclosed(s,from)!==enclosed(s,to);
}
function measure(s,q,scene,a){
  const [who]=q.targets;
  check(q.targets.length===1&&a.target===who&&!(s.effects.some(t=>
    t.spell===id&&t.target===who&&Conditions.inTime(s,t))));
  const u=unit(s,scene,a.place,who);
  check(['tiny','small','medium','large'].includes(u.size)&&(u.width??1)===(u.size==='large'?2:1));
  const b=World.bind(scene,q.actor,{kind:'either',range:30,sight:false},q.targets);
  const object=u.kind==='object';
  if(object)check(u.wornBy===null&&u.carriedBy===null&&u.heldBy==null&&a.detached===true);
  else check(typeof u.willing==='boolean'&&a.willing===u.willing&&(u.willing||integer(u.saves?.dex)));
  return {who,object,position:coords(u.position),size:u.size,save:!object&&!u.willing,cover:b.result.cover[0]};
}
function apply(s,scene,link,d,draw){
  const roll=d.save?save(s,scene,d.who,'dex',link.dc,d.cover,draw):null;
  if(roll?.passes)s.effects=s.effects.filter(t=>t!==link);
  else Object.assign(link,{target:d.who,object:d.object,size:d.size});
  return [{id:d.who,save:roll,enclosed:!roll?.passes}];
}
// The sphere rolls with its occupant. Use a reviewed single ground stride
// and the current effective speed, without granting ordinary walking.
function roll(s,e,scene){
  return follow(s,e,scene,id,'roll','action',null,(out,link,map)=>{
    check(!link.object&&link.target===e.actor&&Conditions.traits(s,e.actor).canMove&&
      Array.isArray(e.path)&&e.path.length>0&&s.stride?.subject===e.actor);
    const fresh=refresh({...s,stride:{...s.stride,spent:0}});
    const speed=fresh.units[e.actor].remaining;
    check(integer(speed)&&10*e.path.length<=speed);
    const moved=[];
    for(const next of e.path){
      const u=out.units[e.actor],position=coords(map.position(next));
      check(step(out,map,link.place,u.position,position,u.width??1));
      shift(out,link.place,[{id:e.actor,position}]);moved.push(position);
    }
    return [{id:e.actor,moved}];
  });
}
// A single measured carry leg. The owning host has already paid the
// carrier's pickup and legal step. No additional move or pickup here.
function carried(before,after,e,scene){
  const a=anchor(before,id,e.instance),b=anchor(after,id,e.instance);
  check(e.kind==='carry'&&a&&b&&e.actor===before.turn.active&&after.turn.active===e.actor&&a.target===b.target&&
    e.actor!==a.target&&e.reviewed===true&&e.pickupPaid===true&&e.contactFree===true&&
    e.revision===before.revision&&after.revision===e.revision+1&&e.stamp===before.sceneStamp&&
    e.stamp===after.sceneStamp&&e.turn===before.turnNo&&after.turnNo===e.turn&&
    e.place===a.place&&a.place===b.place&&a.target===e.target&&
    before.stride?.subject===e.actor&&after.stride?.subject===e.actor&&
    after.stride.spent>=before.stride.spent+5&&!after.interrupt&&!after.pending&&!after.pendingContacts&&
    !after.pendingFall&&!after.focusSave&&!after.review&&!after.turn.prompt&&!enclosed(before,e.actor));
  const map=frame(before,scene,e.place),carrier=unit(before,scene,e.place,e.actor),
    target=unit(before,scene,e.place,e.target),end=after.units[e.actor];
  check(end.place===e.place&&after.units[e.target].place===e.place&&
    key(after.units[e.target].position)===key(target.position)&&distance(carrier.position,target.position)===5&&
    step(before,map,e.place,carrier.position,end.position,carrier.width??1)&&
    step(before,map,e.place,carrier.position,target.position)&&
    step(after,map,e.place,end.position,e.destination)&&
    step(after,map,e.place,target.position,e.destination,target.width??1));
  const out=structuredClone(after);
  shift(out,e.place,[{id:e.target,position:e.destination}]);
  return out;
}
// The host supplies a paid Disintegrate resolution against the globe
// itself, using the separate force-creation continuation, never a hit on
// its occupant. Preserve the occupant and every other concentration link.
function disintegrate(s,e,proof,scene){
  const link=anchor(s,id,proof.instance);
  check(link&&e.actor===proof.actor&&proof.reviewed===true&&proof.authorized===true&&
    proof.stamp===s.sceneStamp&&proof.revision===s.revision&&proof.visible===true&&
    proof.place===link.place&&proof.target===link.target);
  frame(s,scene,link.place);
  const from=unit(s,scene,link.place,e.actor),to=unit(s,scene,link.place,link.target);
  check(distance(from.position,to.position)<=60&&key(to.position)===key(proof.point)&&
    ray(scene,from.position,to.position).visible);
  const out=begin(s,e,'disintegrate',6,0,0);
  out.effects=out.effects.filter(t=>!(t.spell===id&&t.instance===link.instance));
  return out;
}
module.exports=Object.freeze({...handler({id,range:30,material:'hemispheres',measure,apply}),
  enclosed,crosses,roll,carried,disintegrate});
