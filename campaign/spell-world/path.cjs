// Stage one measured leg at a time. The host must settle contacts in order
// before asking for a continuation. Never dispatch an arbitrary client path.
'use strict';
const {step}=require('./movement.cjs');
const {graph,key}=require('./geometry.cjs');
const check=v=>{if(!v)throw Error('Interrupted spell path.')};
function run(input,geometry,command){
  check(input.revision===command.revision&&!input.pendingContacts&&!input.pendingFall&&!input.interrupt&&!input.review);
  const {kind,subject}=command;
  const path=command.path;
  check(!input.spellPath&&['walk','forced'].includes(kind)&&Array.isArray(path)&&path.length&&
    input.units[subject]?.hp>0&&!input.units[subject].dead);
  let world=input,feet=command.feet;
  const map=graph(geometry),events=[];
  for(const [i,to] of path.entries()){
    const from=world.units[subject].position;
    const next=step(world,geometry,{revision:world.revision,subject,kind,feet,path:[to]});
    world=next.world;events.push(...next.events);
    if(next.events.some(x=>x.reason==='stopped'))break;
    if(kind==='forced')feet-=map.edge(from,to).feet;
    if(next.events.length){
      world.pendingContacts=next.events;
      if(i+1<path.length)world.spellPath={subject,kind,turn:world.turnNo,from:key(to),
        stamp:world.sceneStamp,path:structuredClone(path.slice(i+1)),...(kind==='forced'?{feet}:{})};
      break;
    }
  }
  return {world,events};
}
function resume(input,revision,geometry,allow){
  const path=input.spellPath;
  check(path&&!input.pendingContacts&&input.revision===revision&&path.turn===input.turnNo&&
    path.stamp===input.sceneStamp&&key(input.units[path.subject].position)===path.from);
  const {spellPath,...s}=input,u=s.units[path.subject];
  if(u.dead||!u.hp||!allow(s,path))return {world:{...s,revision:revision+1},events:[]};
  return run(s,geometry,{...path,revision});
}
function commitContact(s,revision,settle,draw){
  check(s.revision===revision&&s.pendingContacts?.length&&!s.interrupt&&!s.pendingFall);
  const next=structuredClone(s),event=next.pendingContacts.shift();
  check(event.turn===s.turnNo&&['start','enter'].includes(event.reason));
  if(!next.pendingContacts.length)delete next.pendingContacts;
  const result=settle(next,event,draw);
  check(Array.isArray(result)&&next.revision===s.revision);
  next.revision++;return {world:next,result};
}
module.exports={run,resume,commitContact};
