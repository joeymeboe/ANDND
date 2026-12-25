'use strict';
// XGE p. 157 with the healing limit. Appearing or moving onto a creature
// is not a creature entering the spirit's space. Each heal is optional.
const {ceremony,check,Conditions,subject}=require('../../dm-spell-ceremony.cjs');
const {creature,dice}=require('../../dm-spell-instant.cjs');
const {graph,key}=require('../../spell-world/geometry.cjs');
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const {modifier}=require('./prayer-of-healing.cjs');
const {source,separate}=require('./moonbeam.cjs');
const {ledger}=require('../shared/bonus.cjs');
const Beacon=require('../3/beacon-of-hope.cjs');
const Support=require('../../spell-support.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='healing-spirit';
function inspect(s,q,o,scene,frame){
  check(scene.id===o.place&&scene.revision===s.revision&&o.volumeReviewed===true&&
    key(o.center)===key(frame.point)&&key(frame.positions[0])===key(s.units[q.actor].position)&&
    !Conditions.traits(s,q.actor).blinded&&Number.isSafeInteger(s.turnNo)&&!q.targets.length);
  separate(s,id,o.place,q.actor,[frame.point]);
  return {place:o.place,center:frame.point,origin:frame.positions[0],turn:s.turnNo,
    remaining:Math.max(2,1+modifier(s,q))};
}
function apply(s,c,{place,center,turn,remaining}){
  s.effects.push({spell:id,caster:c.actor,target:c.actor,rank:c.rank,instance:c.instance,
    start:s.clock,until:s.clock+60,concentration:true,anchor:true,remaining,
    surface:{created:turn,place,center,cells:[center],entered:{},start:{}}});
}
function pulse(s,r,k,heal,scene,draw){
  check(typeof heal==='boolean'&&r.remaining>0);
  if(!heal)return {id:k,declined:true};
  const u=creature(s,k),caster=subject(s,r.caster);
  check(Conditions.knownType(u.type)&&!['undead','construct'].includes(u.type)&&
    u.place===r.surface.place&&caster.place===u.place&&scene?.id===u.place&&scene.revision===s.revision&&
    scene.known(r.caster,k)&&scene.ray(caster.position,u.position,k)?.visible===true&&
    !Conditions.traits(s,r.caster).blinded&&[r.caster,k].every(x=>scene.entities.some(v=>
      v.id===x&&key(v.position)===key(s.units[x].position))));
  const {rolls,die}=ledger(draw),count=r.rank-1,maximum=6*count;
  const amount=Beacon.maximized(s,k)?maximum:dice(die,6,count).sum;
  const restored=Support.restore(s,k,amount);
  if(--r.remaining===0)s.effects.splice(s.effects.indexOf(r),1);
  return {id:k,amount,restored,remaining:r.remaining,rolls};
}
function start(s,e,sceneFor,draw){
  const {world,link}=Z.boundary(s,e,id,'start');
  check(e.turn>link.surface.created&&link.surface.entered[e.actor]!==e.turn&&!s.focusSave);
  const event=pulse(world,link,e.actor,e.heal,sceneFor(world,link.caster),draw);
  world.lastSpirit={kind:e.kind,instance:e.instance,event};
  return Links.reconcile(s,world);
}
// The movement owner supplies one measured leg. Mark even a declined
// first entry, so returning in the same turn cannot reopen the decision.
function step(s,e,draw,sceneFor){
  const src=S.source(s,e,id),u=subject(s,e.actor);
  check(['walk','forced'].includes(e.kind)&&e.turn>=src.surface.created&&(u.width??1)===1);
  const entry=!S.same(src.surface.center,u.position)&&S.same(src.surface.center,e.to)&&
    src.surface.entered[e.actor]!==e.turn;
  check(entry?typeof e.heal==='boolean':e.heal===undefined);
  const result=require('../../spell-engine/fields.cjs').step(s,e,draw,sceneFor),n=result.world;
  if(entry&&S.same(n.units[e.actor].position,e.to)){
    check(!result.events.length&&!n.pendingContacts);
    const link=S.active(n,u.place).find(x=>x.spell===id&&x.instance===e.instance);
    check(link);
    link.surface.entered[e.actor]=e.turn;
    result.events.push(pulse(n,link,e.actor,e.heal,sceneFor(n,link.caster),draw));
  }
  return result;
}
function move(s,e){
  const r=source(s,e,id,'move'),{place,center}=r.surface;
  check(e.actor===r.caster&&s.turn.bonus&&Conditions.traits(s,e.actor).canAct&&e.volumeReviewed===true&&
    e.contactFree===true&&Array.isArray(e.path)&&e.path.length>0&&e.path.length<=6);
  const map=graph(S.geometry(s,place));
  let from=center;
  for(const point of e.path){
    const to=S.point(map.position(point));
    check(map.edge(from,to)?.spread===true);
    separate(s,id,place,e.actor,[to]);from=to;
  }
  const n=structuredClone(s),area=S.source(n,e,id).surface;
  area.center=from;area.cells=[from];n.turn.bonus=false;n.revision++;
  return Links.reconcile(s,n);
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'bonus'],components:'VS',focus:true,
  range:['point','feet',60],target:{kind:'point',range:60,sight:true},duration:['timed','minute',1],
  seconds:60,inspect,apply}),start,step,move});
