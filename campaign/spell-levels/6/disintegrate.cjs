// PHB 2014 p. 233 and the corrected "leaves it with 0" threshold.
// Register the creature path only after flat damage and finalization are
// paired by the host. An object never rolls a creature save.
'use strict';
const {check,begin,subject}=require('../../spell-rulings/host.cjs');
const {confirmed}=require('../../spell-world/objects.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {wall}=require('../../spell-world/space.cjs');
const force=require('../5/wall-of-force.cjs');
const id='disintegrate',level=6;
function spec({rank}){
  check(rank===6||rank===7);
  return {target:{kind:'creature',range:60,sight:true},material:{id:'lodestone-and-dust'},
    save:{ability:'dex',half:false},damage:{type:'force',count:rank===6?10:13,sides:6,flat:40}};
}
function finish(before,after,proof){
  const cast=completed(before,after);
  if(!cast||cast.id!==id)return after;
  check(cast.targets.length===1&&after.last.events.length===1);
  const target=cast.targets[0],unit=subject(after,target),event=after.last.events[0];
  check(event.id===target&&typeof event.save.passes==='boolean'&&unit.kind!=='object');
  if(event.save.passes)return after;
  const {count,flat}=spec({rank:cast.rank}).damage;
  check(event.part.type==='force'&&event.part.values.length===count&&
    event.part.sum===event.part.values.reduce((a,b)=>a+b,flat));
  if(event.ward||unit.hp!==0||event.delta.damage<=0)return after;
  check(!after.transforms?.[target]&&proof?.actor===cast.actor&&proof.target===target&&proof.resolvedForm===true&&
    proof.equipmentComplete===true&&proof.instance===cast.instance&&Array.isArray(unit.gear));
  const next=structuredClone(after),u=next.units[target];
  check(u.gear.every(i=>typeof i.magic==='boolean'));
  u.dead=true;u.dust=true;u.gear=u.gear.filter(i=>i.magic);
  delete u.deathSaves;return next;
}
function object(s,e,proof){
  const {next,u}=confirmed(s,e,proof,id,level,60);
  check(proof.visible===true&&u.wornBy===null&&u.carriedBy===null&&typeof u.magicItem==='boolean');
  if(u.magicItem)return next;
  check(u.mundane===true||u.forceCreation===true);
  if(u.massive===true){
    check(Array.isArray(u.parts)&&proof.measuredCube===true);
    const cut=u.parts.filter(p=>p.id===proof.part);
    check(cut.length===1&&cut[0].feet===10&&cut[0].occupied===true);
    cut[0].occupied=false;
    return next;
  }
  check(u.massive===false);
  u.destroyed=true;u.dust=true;u.closed=false;u.fasteners=[];delete u.arcaneLock;
  if(!u.barrier)return next;
  const barrier=next.walls[u.barrier];
  check(barrier?.object===e.targets[0]&&barrier.place===u.place);
  const out=wall(next,next.revision,u.barrier,null);out.revision=next.revision;return out;
}
function endForce(s,e,proof){
  const next=begin(s,e,id,level,0,0);
  const a=subject(s,e.actor),w=s.walls[proof.instance];
  check(w?.spell==='wall-of-force'&&w.place===a.place&&proof.stamp===s.sceneStamp&&
    e.actor===proof.actor&&proof.revision===s.revision&&proof.visible===true&&proof.authorized===true&&
    distance(a.position,proof.point)<=60&&w.edges.some(edge=>edge.split('>').includes(key(proof.point))));
  const out=force.end(next,next.revision,proof.instance,'disintegrate');
  out.revision=next.revision;return out;
}
module.exports={id,level,spec,finish,object,endForce};
