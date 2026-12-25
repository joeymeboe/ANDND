'use strict';
// LLK p. 57, PHB p. 240. Every form, sense packet and touch window needs
// a reviewed source. A roster does not authorize attacks or remote sight.
const {ceremony,check,valid,subject,Conditions,authorize,body,measured,register,
  step,turn,action,ending,clean,distance,n,key,pin}=require('../../dm-spell-called.cjs');
const id='flock-of-familiars',seconds=3600;
const forms=new Set(('bat cat crab frog hawk lizard octopus owl poisonous-snake quipper rat raven '+
  'sea-horse spider weasel').split(' '));
function inspect(s,q,o,scene){
  authorize(s,q,o,scene);
  const u=subject(s,q.actor),other=s.familiarOwners?.[q.actor];
  check(o.touch===true&&o.familiarReview===true&&(other===null||valid(other))&&other===o.existing&&
    o.roster.length===q.rank+1-Number(!!other)&&['celestial','fey','fiend'].includes(o.spirit)&&
    !s.calls?.some(g=>g.spell===id&&g.caster===q.actor));
  const rows=o.roster.map((v,i)=>{
    const b=body(s,o,i),p=v.at;
    check(!(b.id in s.units)&&!reserved(s,b.id)&&b.id!==other&&forms.has(b.ref.species)&&b.ref.type==='beast'&&
      b.unit.width===1&&v.clear===true&&p&&[p.q,p.r,p.z].every(n)&&
      distance(u.position,p)<=5&&scene.knownPoint(q.actor,p)&&scene.ray(u.position,p).clear);
    Object.assign(b.unit,{position:structuredClone(p),owner:q.actor,team:'ally',type:o.spirit,
      mayAttack:false,mayCast:false,familiar:true,canDeliver:true});
    return {id:b.id,unit:b.unit};
  });
  check(new Set(rows.map(r=>key(r.unit.position))).size===rows.length);
  measured(s,o,rows);
  return {rows,other};
}
function apply(s,c,d,draw){
  for(const {unit} of d.rows)unit.initiative=draw(20)+unit.initiativeMod;
  register(s,c,d.rows,seconds,{other:d.other,stored:[],order:'independent'});
}
function link(s,e){
  const {out,g}=step(s,e,id);
  const k=e.member,u=subject(s,k),actor=subject(s,e.actor);
  check(g.members.includes(k)&&!reserved(s,k)&&actor.place===u.place&&
    u.owner===e.actor&&u.familiar===true&&distance(actor.position,u.position)<=5280);
  return {out,g,k};
}
function contact(s,e){
  const {out,g,k}=link(s,e);
  turn(s,e);
  if(e.kind==='senses'){
    check(e.witnessApproved===true&&valid(e.packet)&&!s.familiarSight?.[e.actor]&&
      ['hearing','sight','both'].includes(e.channel));
    action(out);
    (out.familiarSight??={})[e.actor]={member:k,instance:g.instance,turn:e.turn,channel:e.channel,
      packet:e.packet,blinded:true,deafened:true};
  }else{
    check(e.kind==='order'&&e.nonAttack===true&&e.orderApproved===true&&valid(e.order)&&
      !['attack','cast'].includes(e.order));
    out.units[k].order=e.order;
  }
  return out;
}
function releaseSight(s,e){
  const {out,g}=step(s,e,id,false),r=s.familiarSight?.[e.actor];
  check(r&&g.instance===r.instance&&e.turn===s.turnSerial&&e.turn>r.turn&&e.startOfTurn===true&&s.turn.active===e.actor);
  delete out.familiarSight[e.actor];
  return out;
}
// Called by a verified pending touch dispatcher, once for the original cast
// and before its effect. That dispatcher owns all other action and slot costs.
function deliver(s,e){
  const {out,k}=link(s,e);
  const w=s.touchDelivery;
  check(w?.verified===true&&w.caster===e.actor&&w.member===k&&w.serial===e.serial&&n(e.serial)&&
    w.range==='touch'&&w.turn===s.turnSerial&&w.reached===true&&w.unresolved===true&&
    distance(s.units[k].position,s.units[e.actor].position)<=100&&s.units[k].canDeliver===true&&
    Conditions.traits(s,k).canAct&&!Conditions.traits(s,k).noReaction&&
    (s.familiarDelivery?.[e.actor]?.turn??-1)<s.turnSerial);
  out.units[k].canDeliver=false;
  out.touchDelivery.unresolved=false;
  (out.familiarDelivery??={})[e.actor]={turn:s.turnSerial,member:k,serial:w.serial};
  return out;
}
function ready(s,e){
  const {out,k}=link(s,e),u=out.units[k];
  check(s.turn.active===k&&e.startOfTurn===true&&e.turn===s.turnSerial&&
    n(s.turnSerial)&&(u.lastStart??-1)<s.turnSerial);
  u.lastStart=e.turn;u.canDeliver=true;
  return out;
}
// PHB p. 240 via LLK p. 57. Stored familiars have no presence on the
// board. Reserve their IDs even across owners. A digest detects a changed
// snapshot, never substitutes for the host's verified private history.
function reserved(s,k){
  return !!s.calls?.some(g=>g.spell===id&&g.stored.some(r=>r.id===k));
}
const ties=['heldBy','carriedBy','wornBy','rider','mount','attached'];
function detached(s,k,u){
  check(!u.items?.length&&!ties.some(t=>u[t])&&!s.effects.some(t=>t.caster===k||t.target===k)&&
    !Object.values(s.units).some(t=>ties.some(field=>t[field]===k)));
}
function storage(s,g){
  check(g.spell===id&&Array.isArray(g.stored)&&Array.isArray(g.members));
  if(!g.stored.length){check(g.members.length>0&&!g.callOrder);return true}
  const ids=[...g.members,...g.stored.map(r=>r.id)];
  check(n(g.rank)&&g.rank>=2&&g.rank<=7&&(g.other===null||valid(g.other))&&
    ids.length<=g.rank+1-Number(!!g.other)&&new Set(ids).size===ids.length&&
    g.callOrder?.length===ids.length&&new Set(g.callOrder).size===ids.length&&
    ids.every(k=>g.callOrder.includes(k)));
  for(const {id:k,unit:u,digest} of g.stored){
    check(valid(k)&&!(k in s.units)&&k!==g.other&&u.familiar===true&&u.owner===g.caster&&
      u.called===g.instance&&u.kind==='creature'&&u.width===1&&u.hp>0&&!u.dead&&
      u.mayAttack===false&&u.mayCast===false&&!u.conditions.length&&
      s.familiarSight?.[g.caster]?.member!==k&&
      s.calls.filter(c=>c.spell===id&&c.stored.some(r=>r.id===k)).length===1&&
      digest===pin([g.caster,g.instance,g.start,g.until,k,u]));
    detached(s,k,u);
  }
  return true;
}
function pocket(s,e,g,anchor){
  check(e.pocketApproved===true&&e.contactFree===true&&e.gearClear===true&&
    !s.inventory&&!s.ledger&&!s.touchDelivery?.unresolved&&!s.spellPath&&!s.travelPending&&
    !s.familiarSight?.[e.actor]&&g.until===g.start+seconds&&anchor.concentration===true&&
    anchor.target===g.caster&&anchor.rank===g.rank&&anchor.start===g.start&&anchor.until===g.until&&
    subject(s,g.caster).place===e.place&&s.places[e.place]?.authorized===true);
  turn(s,e);
}
function recall(s,e,scene){
  const {out,g,link:anchor}=step(s,e,id);
  storage(s,g);
  pocket(s,e,g,anchor);
  const k=e.member,r=g.stored.find(t=>t.id===k),a=subject(s,g.caster),p=e.point;
  check(r&&e.kind==='recall'&&e.clearance===true&&scene.id===a.place&&scene.revision===s.revision&&
    key(scene.entities.find(t=>t.id===e.actor).position)===key(a.position)&&
    p&&[p.q,p.r,p.z].every(n)&&distance(a.position,p)<=30&&
    !scene.entities.some(t=>t.id===k||key(t.position)===key(p))&&
    scene.knownPoint(g.caster,p)&&scene.ray(a.position,p)?.clear===true);
  const unit={...r.unit,place:a.place,position:{q:p.q,r:p.r,z:p.z}};
  measured(s,e,[{id:k,unit}]);
  action(out);
  out.units[k]=unit;
  g.stored=g.stored.filter(t=>t!==r);
  g.members=g.callOrder.filter(t=>t===k||g.members.includes(t));
  if(!g.stored.length)delete g.callOrder;
  return out;
}
function finishGroup(s,e){
  const {out,g,link:anchor}=step(s,e,id,e.cause==='dismiss'),all=e.cause!=='zero'&&e.cause!=='dismiss';
  storage(s,g);
  if(all){check(e.detachApproved===true);ending(s,e,g,anchor)}
  else{
    const k=e.member;
    check(g.members.includes(k));
    if(e.cause==='zero')check(subject(s,k).hp===0);
    else if(e.permanent===false){
      pocket(s,e,g,anchor);
      const u=out.units[k];
      check(u.familiar===true&&u.owner===g.caster&&u.place===e.place&&!u.conditions.length&&
        u.mayAttack===false&&u.mayCast===false);
      action(out);
      g.callOrder??=g.members.slice();
      g.stored.push({id:k,unit:u,digest:pin([g.caster,g.instance,g.start,g.until,k,u])});
    }else{turn(s,e);check(e.permanent===true);action(out)}
  }
  for(const k of all?g.members.slice():[e.member]){
    check(e.detachApproved===true);
    detached(s,k,s.units[k]);
    g.members=g.members.filter(x=>x!==k);
    if(g.callOrder&&!g.stored.some(r=>r.id===k))g.callOrder=g.callOrder.filter(x=>x!==k);
    if(out.familiarSight?.[e.actor]?.member===k)delete out.familiarSight[e.actor];
    delete out.units[k];
  }
  if(all||!g.members.length&&!g.stored.length)clean(out,g);
  else storage(out,g);
  return out;
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'minute'],range:['point','touch',null],
  target:{kind:'self',range:0},components:'VS',duration:['timed','hour',1],seconds,focus:true,inspect,apply}),
  contact,releaseSight,ready,deliver,finishGroup,recall,storage,reserved});
