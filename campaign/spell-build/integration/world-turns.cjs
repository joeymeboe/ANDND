'use strict';
// Single horizontal world leg, then an explicit, reviewed end event at a
// time. The room reader owns turn order, its clock, and the public view.
const {check,sync,subject,stamp}=require('../../spell-rulings/host.cjs');
const {same,point,has}=require('../../spell-world/surfaces.cjs');
const {distance,graph}=require('../../spell-world/geometry.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const {ordinary}=require('../../spell-world/pending.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const motion=require('../../spell-world/motion.cjs');
const fire=require('../pilot/world-bonfire.cjs');
const terrain=require('./world-terrain.cjs');
const objects=require('./world-objects.cjs');
const sensory=require('./world-sensory.cjs');
const {current}=require('./world-scene.cjs');

function reconcile(before,after){
  return objects.reconcile(before,terrain.reconcile(before,after));
}
function settled(s,e){
  sync(s,e);
  check(e.reviewed===true&&stamp(s.sceneStamp)&&Number.isSafeInteger(e.turn)&&e.turn===s.turnNo&&
    ordinary(s)&&!s.review&&!s.focusSave&&!s.turn.prompt&&!s.interrupt&&!s.counterReview&&!s.pending&&
    !s.pendingFall&&!s.pendingContacts&&!s.spellPath&&!s.travelPending);
}
function step(s,e,draw,sceneFor,host={}){
  settled(s,e);
  const k=e.actor,u=subject(s,k),from=point(u.position),to=point(e.to),place=u.place;
  const frame=sceneFor(s,k);
  current(s,k,frame);
  check(['walk','forced'].includes(e.kind)&&u.kind!=='object'&&!u.dead&&u.hp>0&&
    (u.width??1)===1&&to.z===from.z&&distance(from,to)===5&&has(frame.cells,to)&&
    graph(restricted(s,place)).edge(from,to)?.walk);
  if(e.kind==='walk')check(s.turn.active===k&&frame.knownPoint(k,to));
  else check(e.feet===5);
  const crossings=sensory.due(s,k,from,to);
  const alarms=crossings.map(row=>{
    const source=s.effects.find(r=>r.spell==='alarm'&&r.instance===row.instance&&r.caster===row.caster);
    const remote=source.mode==='mental'&&!source.exclusions.includes(k)&&subject(s,row.caster).place!==place;
    const range=remote?host.alarmRange?.(s,row):null;
    if(remote)check(range?.rangeReviewed===true&&Number.isSafeInteger(range.distanceFeet)&&range.distanceFeet>=0);
    return {...row,...(remote?{rangeReviewed:true,distanceFeet:range.distanceFeet}:{})};
  });
  // motion.leg owns field routing, stride refresh and the only movement debit.
  const run=(state,event,die)=>motion.leg(state,event,{...host,scene:sceneFor},die);
  const result=terrain.step(s,e,draw,sceneFor,run);
  let n=result.world;
  check(n.revision===s.revision+1);
  if(same(n.units[k].position,from))return result;
  check(same(n.units[k].position,to)&&n.units[k].place===place);
  n=objects.moved(s,n,host.reviewTether);
  if(n.effects.some(r=>r.spell==='dancing-lights'))n=sensory.reconcile(n,sceneFor(n,k));
  const events=result.events.slice();
  for(const alarm of alarms){
    // Only stage an actual crossing. The private trigger consumes its own
    // serial, while the owner of the leg advances the revision just once.
    const event={...alarm,actor:k,revision:n.revision,stamp:n.sceneStamp,kind:'enter',from,
      reviewed:true,contactReviewed:true};
    const {world,alert}=sensory.stageTrigger(n,event);
    n=world;
    if(alert)events.push({reason:'alarm',alert});
  }
  check(n.revision===s.revision+1);
  return {world:n,events};
}
function due(s,k){
  const u=subject(s,k);
  if(s.turn.active!==k||u.dead)return [];
  const pending=new Set(terrain.due(s,k));
  const out=[];
  for(const r of s.effects){
    if(r.suppressed||!inTime(s,r))continue;
    if(r.surface&&pending.has(r.instance)&&['grease','snare'].includes(r.spell)||
       r.spell==='create-bonfire'&&r.surface?.place===u.place&&
         (r.surface.end[k]??-1)<s.turnNo&&has(r.surface.cells,u.position)||
       r.spell==='prestidigitation'&&r.mode==='trinket-or-image'&&r.caster===k&&r.through<=s.turnNo)
      out.push({spell:r.spell,instance:r.instance,caster:r.caster});
  }
  return out;
}
function end(s,e,draw,sceneFor){
  settled(s,e);
  check(e.kind==='end'&&s.turn.active===e.actor);
  const choices=due(s,e.actor),r=choices.find(x=>x.instance===e.instance);
  check(r&&r.caster===e.caster&&r.spell===e.spell&&(choices.length===1||e.orderReviewed===true));
  if(r.spell==='create-bonfire')return fire.end(s,e,draw,sceneFor);
  if(r.spell==='prestidigitation')return {world:sensory.expireTurn(s,e),events:[]};
  return terrain.end(s,e,draw,sceneFor);
}
module.exports={step,due,end,reconcile};
