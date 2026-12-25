'use strict';
// XGE p. 154. Suppress flying speed without deleting the underlying
// flight grant. A controlled descent is not a fall or a walk.
const {ceremony,check,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const S=require('../../spell-world/surfaces.cjs');
const {graph,key}=require('../../spell-world/geometry.cjs');
const {save}=require('../../dm-spell-containment.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='earthbind',integer=Number.isSafeInteger;
function idle(s){
  check(!s.pendingFall&&!s.pendingContacts&&!s.spellPath&&!s.travelPending&&!s.pendingLevitation&&
    !s.pendingWhirlwindThrow&&!s.pendingWhirlwindFalls&&!s.pendingBlast&&!s.focusSave);
}
// Explicit floor survey shared with Levitate. All crossed height samples
// must have an authorized opening and no unexpected occupant.
function column(s,k,proof,at=subject(s,k).position){
  const u=subject(s,k),place=u.place;
  check(proof.floorReviewed===true&&proof.contactFree===true&&place===proof.place);
  check(Object.values(s.units).every(x=>x.place!==place||(x.width??1)===1));
  const map=graph(S.geometry(s,place)),from=S.point(map.position(S.point(at)));
  const floor=S.point(map.position(S.point(proof.floor)));
  check(from.q===floor.q&&from.r===floor.r&&from.z>=floor.z);
  return {from,floor,map};
}
function route(s,k,{from,floor,map},z){
  check(integer(z)&&z>=floor.z);
  let p=from;
  while(p.z!==z){
    const to={...p,z:p.z+Math.sign(z-p.z)};
    check(map.edge(p,to)?.spread&&
      !Object.entries(s.units).some(([other,u])=>other!==k&&u.place===s.units[k].place&&
        u.occupies!==false&&!u.destroyed&&S.same(to,u.position)));
    p=to;
  }
  return p;
}
function place(s,k,to,floor){
  const u=subject(s,k);
  u.position={...to};u.airborne=to.z>floor.z;
  if(Object.hasOwn(u,'grounded'))u.grounded=!u.airborne;
}
function inspectTarget(s,q,o,scene,frame,ability){
  idle(s);
  const k=q.targets[0],u=subject(s,k),actor=s.units[q.actor];
  const grants=s.casters[q.actor].grants.filter(g=>g.id===q.id&&g.rank===q.rank&&
    g.mode===q.mode&&g.provider===q.provider);
  check(k===o.target&&s.turn.active===q.actor&&scene.id===o.place&&scene.revision===s.revision&&
    !u.dead&&!u.destroyed&&u.place===o.place&&key(frame.positions[0])===key(actor.position)&&
    key(frame.positions[1])===key(u.position)&&scene.entities.find(e=>e.id===k)?.kind===(u.kind??'creature')&&
    grants.length===1&&integer(grants[0].dc)&&grants[0].dc>0&&integer(s.turnNo)&&s.turnNo>=0&&
    !s.effects.some(t=>t.target===k&&['earthbind','levitate'].includes(t.spell)&&
      t.caster!==q.actor&&Conditions.inTime(s,t)));
  if(ability)check(integer(u.saves?.[ability]));
  const auras=ability&&Saves.hasAuras(s)?Saves.measure(s,{save:{ability,half:false}},{ids:[k]},scene):null;
  return {target:k,place:u.place,positions:frame.positions,dc:grants[0].dc,turn:s.turnNo,auras};
}
function inspect(s,q,o,scene,frame){
  const data=inspectTarget(s,q,o,scene,frame,'str'),k=data.target,u=s.units[k];
  const survey=column(s,k,o),{floor,from}=survey;
  check(u.kind!=='object'&&u.occupies!==false&&integer(s.roundNo)&&s.roundNo>=0&&
    u.airborne===(from.z>floor.z));
  const to=route(s,k,survey,Math.max(floor.z,from.z-12));
  return {...data,floor,from,to,round:s.roundNo};
}
function apply(s,c,{target,dc,place:site,floor,from,to,round},draw,scene){
  const roll=save(s,{...scene,revision:s.revision},target,'str',dc,0,draw);
  s.last.events=[{id:target,save:roll,from,to:roll.passes?from:to}];
  if(roll.passes)return;
  place(s,target,to,floor);
  s.effects.push({spell:id,caster:c.actor,target,rank:c.rank,instance:c.instance,concentration:true,
    start:s.clock,until:s.clock+60,place:site,round,floor,descending:to.z>floor.z});
}
const rule=ceremony({id,level:2,casting:[1,'action'],range:['point','feet',300],
  target:{kind:'creature',range:300,sight:true},duration:['timed','minute',1],seconds:60,
  focus:true,components:'V',inspect,apply});
function active(s,k){
  return s.effects.find(r=>r.spell===id&&r.target===k&&!r.suppressed&&Conditions.inTime(s,r));
}
function flight(s,k,base){
  check(integer(base)&&base>=0);
  return active(s,k)?0:base;
}
const descending=(s,k)=>active(s,k)?.descending===true;
function round(s,e){
  sync(s,e);idle(s);
  const k=e.actor,link=active(s,k),u=s.units[k];
  check(e.kind==='round'&&e.reviewed===true&&link?.instance===e.instance&&link.descending&&
    e.round===s.roundNo&&e.round===link.round+1&&link.place===u.place&&
    !s.pending&&!s.interrupt&&!s.review&&!s.turn.prompt&&u.airborne===true);
  const survey=column(s,k,e),{from,floor}=survey;
  const to=route(s,k,survey,Math.max(floor.z,from.z-12));
  const n=structuredClone(s);
  place(n,k,to,floor);
  Object.assign(active(n,k),{round:e.round,floor,descending:to.z>floor.z});
  n.lastEarthbind={actor:k,instance:e.instance,round:e.round,from,to};
  n.revision++;return Links.reconcile(s,n);
}
module.exports=Object.freeze({...rule,active,flight,descending,round,
  vertical:Object.freeze({idle,column,route,place,inspectTarget})});
