'use strict';
// Consume a staged, authorized turn change. Turn choice, clock and rolls
// remain under the host. Do not advance the turn from an area or UI tap.
const {isDeepStrictEqual:equal}=require('node:util');
const {check}=require('../spell-rulings/host.cjs');
const Links=require('../spell-engine/links.cjs');
const guard=require('../spell-levels/3/spirit-guardians.cjs');
const {step}=require('./movement.cjs');
const {commitContact}=require('./path.cjs');
const {restricted}=require('./space.cjs');
const {key}=require('./geometry.cjs');
function clear(s){
  check(require('./pending.cjs').settled(s)&&!s.pending&&!s.pendingContacts&&!s.spellPath&&!s.pendingFall&&!s.focusSave&&
    !s.interrupt&&!s.review&&!s.turn.prompt&&!s.travelPending);
}
function measure(s,k,sceneFor){
  const scene=sceneFor(s,k);
  check(scene.id===s.units[k].place&&scene.revision===s.revision&&
    scene.entities.some(row=>row.id===k&&key(row.position)===key(s.units[k].position)));
  return scene;
}
// A turn may be saved between the position check and the roll. Keep the
// event private, rebuild its identity and location before paying damage.
function cloud(s,k){
  const S=require('./surfaces.cjs'),u=s.units[k];
  const local=S.active(s,u.place).filter(t=>t.surface.cells&&S.has(t.surface.cells,u.position));
  const rows=local.filter(t=>t.spell==='cloud-of-daggers');
  if(!rows.length||u.dead||u.kind==='object'||u.occupies===false)return;
  const [t]=rows;
  check(local.length===1&&s.turnNo>t.surface.created&&s.turnNo>(t.surface.start[k]??-1)&&
    s.turnNo>(t.surface.entered[k]??-1));
  return {source:t.spell,reason:'start',subject:k,instance:t.instance,caster:t.caster,
    turn:s.turnNo,place:u.place,at:key(u.position)};
}
function start(before,after,sceneFor){
  clear(before);clear(after);
  const k=after.turn.active;
  check(after.units[k]&&before.sceneStamp===after.sceneStamp&&before.clock===after.clock&&
    before.turnNo+1===after.turnNo&&before.turnSerial+1===after.turnSerial&&
    before.revision+1===after.revision&&equal(before.units,after.units)&&
    equal(before.areas,after.areas)&&equal(before.effects,after.effects));
  const scene=measure(after,k,sceneFor);
  let n=Links.turnStart(before,structuredClone(after),scene);
  // Do not project an unrelated floor onto another active caster.
  for(const [name,a] of Object.entries(n.areas)){
    if(a.source?.spell===guard.id&&a.place===scene.id)n=guard.refresh(n,scene,name);
  }
  const {world,events}=step({...n,revision:before.revision,turnNo:before.turnNo},restricted(n,scene.id),
    {kind:'start',turnNo:n.turnNo,revision:before.revision,subject:k});
  const due=cloud(world,k);
  if(due){check(!events.length);events.push(due)}
  if(events.length)world.pendingContacts=events;
  return {world,events};
}
function settle(s,revision,sceneFor,draw){
  const event=s.pendingContacts?.[0],a=s.areas?.[event?.area];
  check(event&&!s.focusSave&&!s.pending&&!s.review&&(!a||a.source?.spell===guard.id)&&
    (event.reason!=='start'||event.subject===s.turn.active));
  if(event.source==='cloud-of-daggers'){
    const k=s.turn.active;
    check(s.revision===revision&&s.pendingContacts.length===1&&equal(event,cloud(s,k)));
    const next=structuredClone(s);delete next.pendingContacts;clear(next);
    const {world,events}=require('../spell-levels/2/cloud-of-daggers.cjs').start(next,
      {actor:k,revision,stamp:s.sceneStamp,turn:event.turn,instance:event.instance,reviewed:true,kind:'start'},
      draw,(n,id)=>measure(n,id,sceneFor));
    return {world,result:events};
  }
  const {world,result}=commitContact(s,revision,(n,e,die)=>
    guard.contact(n,e,die,measure(n,e.subject,sceneFor)),draw);
  return {world:Links.reconcile(s,world),result};
}
module.exports={start,settle};
