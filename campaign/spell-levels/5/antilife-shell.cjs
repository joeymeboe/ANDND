'use strict';
// PHB 2014 p. 213. Test the boundary on each measured leg, independently
// of allegiance, willingness and sight. Never move a bystander with the shell.
const {aura,inside,measured}=require('../4/aura-of-life.cjs');
const {knownType}=require('../../spell-engine/conditions.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {step}=require('../../spell-world/movement.cjs');
const rule=aura('antilife-shell',5,{shell:true});
const check=v=>{if(!v)throw Error('Unavailable shell crossing.')};
function affected(unit){
  if(unit.dead||unit.kind==='object')return false;
  check(knownType(unit.type));
  return !['construct','undead'].includes(unit.type);
}
function crossed(scene,center,from,to){
  return inside(scene,center,from,rule.radius)!==inside(scene,center,to,rule.radius);
}
// For a bodily reach pass every traversed cell, including the destination.
// This only tests this shell. Other range, sight and geometry gates remain.
function permits(s,scene,subject,path,kind){
  check(['body','touch','spell','ranged','reach'].includes(kind)&&Array.isArray(path)&&path.length);
  const unit=measured(s,scene,subject);
  if(['spell','ranged','reach'].includes(kind))return true;
  const sources=rule.sources(s).filter(e=>e.caster!==subject&&s.units[e.caster].place===s.units[subject].place);
  if(!sources.length||!affected(s.units[subject]))return true;
  let from=unit.position;
  for(const to of path){
    check(distance(from,to)===5&&scene.cells.some(p=>key(p)===key(to)));
    if(sources.some(({caster})=>crossed(scene,measured(s,scene,caster).position,from,to)))return false;
    from=to;
  }
  return true;
}
// Run on the host's staged copy before paying for a stride or publishing
// contacts. A rejected walk is free. Forced movement stops at the last cell.
function leg(s,geometry,sceneFor,command){
  const {subject,kind,path,revision}=command;
  check(['walk','forced'].includes(kind)&&revision===s.revision&&path?.length===1);
  const scene=sceneFor(s),from=measured(s,scene,subject).position;
  // First verify the legal edge, occupancy, budget and destination in the
  // shared reducer. Discard its staged changes on a barred crossing.
  const moved=step(s,geometry,command);
  const {world,events}=moved;
  if(key(world.units[subject].position)===key(from))return moved;
  if(!permits(s,scene,subject,path,'body')){
    check(kind==='forced');
    const stopped=structuredClone(s);
    stopped.revision++;
    return {world:stopped,events:[{subject,reason:'stopped',at:{...from}}]};
  }
  const source=rule.sources(s).find(e=>e.caster===subject);
  if(!source)return moved;
  const after=sceneFor(world),to=measured(world,after,subject).position;
  for(const [id,unit] of Object.entries(s.units)){
    if(id===subject||unit.dead||unit.kind==='object'||unit.place!==s.units[subject].place)continue;
    const pos=measured(s,scene,id).position;
    if(distance(from,pos)>rule.radius&&distance(to,pos)>rule.radius)continue;
    if(!affected(unit)||inside(scene,from,pos,rule.radius)===inside(after,to,pos,rule.radius))continue;
    world.effects=world.effects.filter(e=>!(e.spell===rule.id&&e.caster===subject&&e.instance===source.instance));
    events.push({subject,reason:'shell-ended',instance:source.instance});
    break;
  }
  return moved;
}
module.exports=Object.freeze({...rule,permits,leg});
