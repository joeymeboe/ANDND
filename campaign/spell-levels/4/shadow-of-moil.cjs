'use strict';
// XGE p. 164. Personal obscuration and surrounding light are separate.
// Seeing in ordinary darkness alone never removes the shroud.
const {action}=require('../5/destructive-wave.cjs');
const {check,Conditions,World,creature,dice,series}=require('../../dm-spell-instant.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const id='shadow-of-moil';
const material=Object.freeze({id:'gem-encased-undead-eye',minCopper:15000});
function measure(s,q,scene,target){
  check(!Object.hasOwn(q,'decision'));
  return World.bind(scene,q.actor,target,q.targets).positions;
}
function active(s,actor){
  return s.effects.findLast(e=>e.spell===id&&e.caster===actor&&e.target===actor&&e.concentration&&
    !e.suppressed&&Conditions.inTime(s,e));
}
function resist(s,target){return active(s,target)?['radiant']:[]}
function light(s,actor,place,point,base){
  check(['bright','dim','dark'].includes(base));
  const unit=s.units[actor];
  if(!active(s,actor)||unit.place!==place||distance(unit.position,point)>10)return base;
  return base==='bright'?'dim':'dark';
}
function obscured(s,observer,target,perceives){
  check(typeof perceives==='boolean');
  return observer!==target&&!perceives&&!!active(s,target);
}
// Contribute only this spell's observer-relative modifiers. Other causes
// of impaired vision and advantage remain with the encounter owner.
function modifiers(s,attacker,target,perceives){
  const hidden=(from,to)=>from!==to&&!!active(s,to)&&obscured(s,from,to,perceives(from,to));
  return {advantage:Number(hidden(target,attacker)),disadvantage:Number(hidden(attacker,target))};
}
function view(s,scene,observer,perceives){
  return {...scene,ray:(a,b,target)=>{
    const line=scene.ray(a,b,target);
    if(!line?.visible||!target||!active(s,target))return line;
    return obscured(s,observer,target,perceives(observer,target))?{...line,visible:false}:line;
  }};
}
// Called once at the verified hit boundary, before any later concentration
// change. Store its rolls on that event's staged transaction.
function retaliate(s,hit,draw,auraScene){
  const {attacker,target,serial,instance}=hit;
  check(s.revision===hit.revision&&hit.reviewed===true&&hit.kind==='attack'&&
    Number.isSafeInteger(serial)&&serial>=0&&typeof hit.passes==='boolean');
  const src=active(s,target);
  if(!hit.passes||!src)return null;
  check(instance===src.instance&&serial>(src.lastAttack??-1));
  const u=creature(s,attacker),v=s.units[target];
  if(u.place!==v.place||distance(u.position,v.position)>10)return null;
  const event={id:attacker,instance,serial,rolls:[]};
  const die=series(event.rolls,draw);
  damage(s,event,{type:'necrotic',...dice(die,8,2)},{magical:true,auraScene},die);
  const retained=active(s,target);
  if(retained?.instance===instance)retained.lastAttack=serial;
  return event;
}
module.exports=Object.freeze({...action({id,level:4,components:'VSM',range:['point','self',null],
  duration:['timed','minute',1],seconds:60,focus:true,target:{kind:'self',range:0},material,
  measure,apply:()=>[]}),material,active,resist,light,obscured,modifiers,view,retaliate});
