'use strict';
// PHB p. 255. One verified subject and floor. Changing a creature's
// altitude and climbing against a fixed support use separate budgets.
const {ceremony,check,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const {save}=require('../../dm-spell-containment.cjs');
const {vertical:V}=require('./earthbind.cjs');
const {physical}=require('./immovable-object.cjs');
const S=require('../../spell-world/surfaces.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const {ledger}=require('../shared/bonus.cjs');
const Timing=require('../../../game/spell-timing.js');
const Links=require('../../spell-engine/links.cjs');
const id='levitate',integer=Number.isSafeInteger;
function active(s,k){
  return s.effects.find(t=>t.spell===id&&t.target===k&&!t.suppressed&&Conditions.inTime(s,t));
}
function heldAloft(s,k){
  return !!(active(s,k)&&s.units[k].airborne||s.pendingLevitation?.some(r=>r.target===k));
}
function loose(s,k,serial){
  const u=physical(s,k,serial,500);
  check(u.loose===true&&!u.fixed&&!u.anchored&&!u.attached&&!Conditions.active(s,k,'immovable-object'));
}
function site(s,place){
  return S.hash([s.sceneStamp,s.places[place],s.walls,s.areas,S.active(s,place).map(r=>r.surface)]);
}
function inspect(s,q,o,scene,frame){
  const k=q.targets[0],u=subject(s,k),object=u.kind==='object';
  if(object)loose(s,k,o.objectInstance);
  else check(u.occupies!==false&&typeof u.willing==='boolean'&&
    scene.entities.find(x=>x.id===k)?.willing===u.willing);
  const resist=!object&&!u.willing;
  const data=V.inspectTarget(s,q,o,scene,frame,resist?'con':null);
  const survey=V.column(s,k,o),{from,floor}=survey;
  check(Number.isFinite(u.weightLb)&&u.weightLb>=0&&u.weightLb<=500&&
    u.airborne===(from.z>floor.z)&&integer(o.rise)&&o.rise>=0&&o.rise<=20&&o.rise%5===0);
  const to=V.route(s,k,survey,from.z+o.rise/5);
  check(k===q.actor||distance(s.units[q.actor].position,to)<=60);
  return {...data,floor,from,to,resist,weightLb:u.weightLb,serial:object?u.instance:null,
    survey:site(s,u.place)};
}
function apply(s,c,{target,place,dc,from,to,floor,resist,serial,survey},draw,scene){
  const roll=resist?save(s,{...scene,revision:s.revision},target,'con',dc,0,draw):null;
  s.last.events=[{id:target,save:roll,from,to:roll?.passes?from:to}];
  if(roll?.passes)return;
  V.place(s,target,to,floor);
  s.effects.push({spell:id,caster:c.actor,target,instance:c.instance,rank:c.rank,
    start:s.clock,until:s.clock+600,concentration:true,serial,place,floor,survey});
}
function handler(material='small-leather-loop'){
  check(['small-leather-loop','cup-shaped-gold-wire'].includes(material));
  return ceremony({id,level:2,range:['point','feet',60],casting:[1,'action'],
    target:{kind:'either',range:60,sight:true},duration:['timed','minute',10],
    seconds:600,focus:true,material,inspect,apply});
}
function source(s,e,kind){
  sync(s,e);V.idle(s);
  const r=active(s,e.target),u=subject(s,e.target);
  check(r&&r.instance===e.instance&&e.reviewed===true&&e.kind===kind&&e.place===r.place&&
    u.place===r.place&&s.turn.active===e.actor&&s.turnNo===e.turn&&integer(e.turn)&&
    !s.pending&&!s.interrupt&&!s.review&&!s.turn.prompt&&Conditions.traits(s,e.actor).canAct);
  if(r.serial)loose(s,e.target,r.serial);
  else check(u.kind!=='object'&&!u.dead);
  return r;
}
function spend(s,k,cost){
  const u=s.units[k];
  check(Conditions.traits(s,k).canMove&&integer(u.remaining)&&u.remaining>=cost);
  if(s.stride){
    check(s.stride.subject===k&&s.stride.turn===s.turnNo&&integer(s.stride.spent));
    s.stride.spent+=cost;
  }
  u.remaining-=cost;
}
function adjust(s,e){
  const r=source(s,e,'adjust'),{actor,target:k,turn,feet}=e;
  const spent=r.adjusted===turn?r.feet:0;
  check(actor===r.caster&&integer(feet)&&feet!==0&&feet%5===0&&spent+Math.abs(feet)<=20);
  const survey=V.column(s,k,e),{from,floor}=survey;
  const to=V.route(s,k,survey,from.z+feet/5);
  const n=structuredClone(s);
  if(actor===k)spend(n,k,Math.abs(feet));
  else{
    const caster=subject(s,actor);
    check(caster.place===e.place&&distance(caster.position,from)<=60&&distance(caster.position,to)<=60);
    n.turn=Timing.use(n.turn,actor,'action',0);
  }
  V.place(n,k,to,floor);
  Object.assign(active(n,k),{adjusted:turn,feet:spent+Math.abs(feet),floor,survey:site(s,e.place)});
  n.lastLevitation={actor,target:k,instance:e.instance,from,to};
  n.revision++;return Links.reconcile(s,n);
}
// A reviewed five-foot handhold or push against a fixed surface. The
// host specifies whether the climb is difficult enough to require a check.
function climb(s,e,scene,draw){
  const r=source(s,e,'climb'),k=e.actor,u=s.units[k];
  check(k===r.target&&!r.serial&&e.fixed===true&&e.reachable===true&&
    scene.id===e.place&&scene.revision===s.revision);
  const {from:to,floor,map}=V.column(s,k,e,e.to),from=S.point(u.position);
  const support=map.position(S.point(e.support)),edge=map.edge(from,to);
  check(distance(from,support)<=5&&distance(to,support)<=5&&
    scene.ray(from,support)?.clear===true&&scene.ray(to,support)?.clear===true&&
    edge?.spread&&edge.feet===5&&!Object.values(s.units).some(v=>v.place===u.place&&
      v.occupies!==false&&S.same(v.position,to)));
  const n=structuredClone(s),{die,rolls}=ledger(draw);
  spend(n,k,u.climbSpeed>0?5:10);
  let result=null;
  if(e.checkDC!==null){
    check(integer(e.checkDC)&&e.checkDC>0&&integer(u.skills?.athletics));
    result=abilityCheck(n,k,{ability:'str',dc:e.checkDC,mod:u.skills.athletics,guidance:e.guidance,
      fearInSight:e.fearInSight,...u.checkModifiers?.str},die);
  }
  if(!result||result.passes){
    V.place(n,k,to,floor);
    Object.assign(active(n,k),{floor,survey:site(s,e.place)});
  }
  n.lastClimb={actor:k,instance:e.instance,from,to:n.units[k].position,result,rolls};
  n.revision++;return Links.reconcile(s,n);
}
function land(s,r,proof){
  const k=r.target;
  if(r.serial)loose(s,k,r.serial);
  const survey=V.column(s,k,proof);
  const to=V.route(s,k,survey,survey.floor.z);
  V.place(s,k,to,survey.floor);
  s.lastFloat={target:k,instance:r.instance,from:survey.from,to};
}
// A known, still-clear column can settle in the ending transaction.
// Changed geometry or a blocked landing remains a private host decision.
function reconcile(before,after){
  let n=after;
  for(const r of before.effects){
    if(r.spell!==id||r!==active(before,r.target)||active(after,r.target))continue;
    const u=after.units[r.target];
    if(!u||u.destroyed||!u.airborne)continue;
    if(n===after)n=structuredClone(after);
    try{
      check(r.place===u.place&&r.survey===site(n,r.place)&&!n.pendingFall&&!n.pendingContacts);
      land(n,r,{place:r.place,floor:r.floor,contactFree:true,floorReviewed:true});
    }catch(error){
      if(!['Unavailable spell ruling.','Unmeasured spell geometry.'].includes(error.message))throw error;
      (n.pendingLevitation??=[]).push({target:r.target,instance:r.instance,serial:r.serial});
    }
  }
  return n;
}
function settle(s,e){
  sync(s,e);
  const r=s.pendingLevitation?.[0];
  check(e.reviewed===true&&e.kind==='land'&&r&&r.target===e.actor&&r.instance===e.instance&&
    !s.pendingContacts&&!s.pendingFall&&!s.interrupt&&!s.turn.prompt&&!active(s,e.actor));
  const n=structuredClone(s);
  land(n,r,e);
  n.pendingLevitation.shift();
  if(!n.pendingLevitation.length)delete n.pendingLevitation;
  n.revision++;return Links.reconcile(s,n);
}
module.exports=Object.freeze({...handler(),handler,active,heldAloft,adjust,climb,reconcile,settle});
