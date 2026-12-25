// 2014 PHB pp. 198, 265. The host supplies a measured Large footprint,
// rider permission and appearance. No free travel, party slot or map access.
'use strict';
const {build,group,reconcile}=require('../../spell-rulings/summons.cjs');
const {check,valid,choice,subject,sync}=require('../../spell-rulings/host.cjs');
const {distance,graph,key}=require('../../spell-world/geometry.cjs');
const {land}=require('../../spell-world/space.cjs');
const {traits}=require('../../spell-engine/conditions.cjs');
const {action}=require('../5/mislead.cjs');
const id='phantom-steed';
function extra(s,o){
  check(subject(s,o.rider).place===o.place&&valid(o.appearance)&&
    s.places[o.place].steedLooks.includes(o.appearance));
  return {rider:o.rider,look:o.appearance,tack:['saddle','bit','bridle']};
}
function nearby(u,to,feet=5){
  const {q,r,z}=u.position;
  return [0,1].some(x=>[0,1].some(y=>distance({q:q+x,r:r+y,z},to)<=feet));
}
function status(s,e){
  const g=group(s,e);
  check(g.spell===id);
  return {rider:g.rider,speed:100,miles:10,fastMiles:13,look:g.look,tack:g.tack.slice()};
}
function equip(s,e){
  const g=group(s,e),u=s.units[g.members[0]];
  check(g.spell===id&&g.tack.includes(e.item)&&e.place===u.place);
  graph(s.places[e.place]).position(e.at);
  const next=structuredClone(s);
  if(!nearby(u,e.at,10))next.summons[e.group].tack=g.tack.filter(x=>x!==e.item);
  next.revision++;
  return next;
}
function dismiss(s,e){
  check(group(s,e).spell===id);
  return reconcile(action(s,e),{[e.group]:'dismiss'});
}
function ride(s,e){
  sync(s,e);
  const g=choice(s.summons,e.group),u=s.units[g.members[0]],r=subject(s,e.actor);
  const site=choice(s.places,g.place);
  check(e.reviewed===true&&g.instance===e.instance&&g.spell===id&&e.actor===g.rider&&
    u.place===g.place&&r.place===g.place&&s.turn.active===e.actor&&e.open===true&&
    !s.pending&&!s.interrupt&&!s.review&&!s.pendingFall&&!s.turn.prompt&&site.authorized===true&&
    Number.isSafeInteger(s.turnNo)&&s.turnNo>(g.lastTurn??-1)&&traits(s,e.actor).canMove&&
    Number.isSafeInteger(r.speed)&&r.speed>0&&Number.isSafeInteger(r.remaining)&&r.remaining>=Math.floor(r.speed/2)&&
    (r.width??1)===1);
  let next=structuredClone(s);
  const to=e.to;
  if(e.kind==='mount'){
    group(s,{...e,actor:g.caster});
    check(!g.mounted&&r.occupies!==false&&nearby(u,r.position)&&e.suitable===true);
    next.summons[e.group].mounted=true;
    Object.assign(next.units[e.actor],{position:{...u.position},occupies:false});
  }else{
    check(e.kind==='dismount'&&g.mounted&&nearby(u,to)&&
      (g.fading?s.clock<=g.fading:s.clock<g.until)&&site.ground.some(p=>key(p)===key(to)));
    const result=land(next,s.revision,g.place,[{id:e.actor,position:to}]);
    check(result.arrived);
    next=result.state;
    delete next.summons[e.group].mounted;
    next.units[e.actor].occupies=true;
  }
  next.summons[e.group].lastTurn=s.turnNo;
  next.units[e.actor].remaining-=Math.floor(r.speed/2);
  next.revision=s.revision+1;
  return next;
}
module.exports=build({id,source:'phb',page:265,level:3,minute:true,mount:true,feet:30,
  branches:()=>[{count:1}],extra},{status,equip,dismiss,ride});
