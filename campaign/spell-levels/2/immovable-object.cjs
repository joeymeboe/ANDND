'use strict';
// EGW 187. An approved physical projection is the sole inventory authority.
// A client never supplies an object instance, password, load or endpoint.
const {ceremony,check,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {stamp}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const {measured}=require('../../spell-world/relocation.cjs');
const {graph,key,distance}=require('../../spell-world/geometry.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='immovable-object';
function tier(rank){
  check(Number.isSafeInteger(rank)&&rank>=2&&rank<=7);
  return rank>=6?{seconds:null,bonus:10,capacityLb:20000}:
    rank>=4?{seconds:86400,bonus:5,capacityLb:8000}:{seconds:3600,bonus:0,capacityLb:4000};
}
// Both spells require exactly one object, no second inventory or stale alias.
function unique(s,item,serial,holder){
  check(!s.inventory&&!s.ledger&&stamp(serial));
  for(const [k,u] of Object.entries(s.units)){
    check(k===item||u.instance!==serial);
    for(const list of [u.held,u.items])check((list??[]).filter(v=>v===item).length===Number(k===holder));
  }
  for(const c of Object.values(s.casters))
    check(!c.components?.items?.some(v=>v.id===item||v.instance===serial));
  for(const r of Object.values(s.wristpockets??{}))
    if(r.stored)check(item!==r.item&&serial!==r.serial);
}
function physical(s,item,serial,max,holder=null){
  const t=subject(s,item);
  check(t.kind==='object'&&t.instance===serial&&t.destroyed===false&&t.occupies===false&&
    t.wornBy===null&&t.heldBy===holder&&t.carriedBy===holder&&
    Number.isFinite(t.weightLb)&&t.weightLb>=0&&t.weightLb<=max&&typeof t.airborne==='boolean');
  unique(s,item,serial,holder);
  measured(s,t.place,t.position);
  if(holder){
    const u=subject(s,holder);
    check(!t.airborne&&u.place===t.place&&key(u.position)===key(t.position)&&u.held.length<=2);
  }
  return t;
}
function inspect(s,q,o,scene,frame){
  const item=o.item,actor=subject(s,q.actor),t=physical(s,item,o.objectInstance,10);
  const {bonus,capacityLb,seconds}=tier(q.rank);
  check(o.touch===true&&q.targets[0]===item&&o.place===t.place&&s.turn.active===q.actor&&
    scene.id===t.place&&scene.revision===s.revision&&key(frame.positions[0])===key(actor.position)&&
    key(frame.positions[1])===key(t.position)&&!s.effects.some(r=>r.target===item&&Conditions.inTime(s,r))&&
    !s.travelPending&&!s.pendingFall&&Number.isSafeInteger(s.clock+(seconds??0)));
  const grants=s.casters[q.actor].grants.filter(g=>g.id===id&&g.provider===q.provider&&g.mode===q.mode&&g.rank===q.rank);
  check(grants.length===1&&Number.isSafeInteger(grants[0].dc));
  check((o.passwordRef===null||stamp(o.passwordRef))&&Array.isArray(o.designees));
  const exempt=[q.actor,...o.designees];
  check(new Set(exempt).size===exempt.length&&exempt.every(k=>(subject(s,k).kind??'creature')==='creature'));
  return {item,objectInstance:t.instance,positions:frame.positions,weight:t.weightLb,airborne:t.airborne,seconds,
    dc:grants[0].dc+bonus,capacityLb,passwordRef:o.passwordRef,exempt};
}
function apply(s,c,{item,objectInstance,seconds,dc,capacityLb,passwordRef,exempt}){
  s.effects.push({spell:id,caster:c.actor,target:item,rank:c.rank,instance:c.instance,concentration:false,
    start:s.clock,until:seconds===null?null:s.clock+seconds,objectInstance,dc,capacityLb,passwordRef,
    exempt,unlockedUntil:s.clock});
}
function fixed(s,item,actor){
  subject(s,actor);
  const r=H.live(s,id,item);
  if(!r)return false;
  physical(s,item,r.objectInstance,10);
  return s.clock>=r.unlockedUntil&&!r.exempt.includes(actor);
}
function stage(s,e){
  const {out,row}=H.stage(s,id,e,e.item);
  check(e.objectInstance===row.objectInstance&&!s.travelPending&&!s.focusSave);
  return {out,row,t:physical(out,e.item,row.objectInstance,10)};
}
function nearby(s,e,t){
  const a=subject(s,e.actor);
  check(e.clear===true&&a.place===t.place&&(a.kind??'creature')==='creature'&&!a.dead&&a.hp>0&&
    distance(measured(s,a.place,a.position),t.position)<=5);
  return a;
}
function speak(s,e){
  const {out,row,t}=stage(s,e);
  nearby(s,e,t);
  check(e.kind==='speak'&&row.passwordRef!==null&&e.matched===row.passwordRef&&e.audible===true&&
    Conditions.traits(s,e.actor).canSpeak&&Number.isSafeInteger(s.clock+60));
  row.unlockedUntil=s.clock+60;
  return out;
}
// The host has already resolved normal handling costs for an exempt mover.
// A contested move always consumes the action, even on a failed check.
function move(s,e,draw){
  const {out,row,t}=stage(s,e),a=nearby(s,e,t);
  check(s.turn.active===e.actor&&Conditions.traits(s,e.actor).canAct&&e.movementApproved===true&&
    e.contactFree===true&&typeof e.airborne==='boolean'&&Array.isArray(e.path)&&e.path.length>0&&e.path.length<=2);
  const map=graph(restricted(s,t.place));
  let pos=t.position,feet=0;
  for(const to of e.path){
    const step=map.edge(pos,to);
    check(step?.walk);feet+=step.feet;pos=map.position(to);
  }
  check(feet<=10&&key(pos)!==key(t.position));
  const rolls=[],result={spell:id,instance:row.instance,item:e.item,actor:e.actor,rolls,moved:true};
  if(fixed(s,e.item,e.actor)){
    check(e.kind==='force'&&Number.isSafeInteger(a.checks?.str));
    out.turn=Timing.use(out.turn,e.actor,'action',0);
    result.check=abilityCheck(out,e.actor,{dc:row.dc,mod:a.checks.str,ability:'str',advantage:e.advantage,
      disadvantage:e.disadvantage,fearInSight:e.fearInSight,guidance:e.guidance},H.die(draw,rolls));
    result.moved=result.check.passes;
  }else check(e.kind==='ordinary'&&e.paid===true);
  if(result.moved){t.position={...pos};t.airborne=e.airborne}
  out.lastObjectMove=result;
  return out;
}
// Only a confirmed, unobstructed vertical landing is supported. Other
// collisions and loads with occupants must remain in the host's review.
function support(s,e){
  const {out,row,t}=stage(s,e);
  check(e.kind==='load'&&e.loadApproved===true&&t.airborne&&s.clock>=row.unlockedUntil&&
    Number.isFinite(e.pounds)&&e.pounds>=0);
  const fell=e.pounds>row.capacityLb;
  if(fell){
    const to=measured(s,t.place,e.landing);
    check(e.clear===true&&e.contactFree===true&&e.floor===true&&to.q===t.position.q&&to.r===t.position.r&&
      (to.z??0)<(t.position.z??0));
    t.position={...to};t.airborne=false;
  }
  out.lastObjectLoad={spell:id,item:e.item,instance:row.instance,pounds:e.pounds,fell};
  return out;
}
const rule=ceremony({id,level:2,casting:[1,'action'],range:['point','touch',null],
  target:{kind:'object',range:5,sight:false},duration:['timed','hour',1],seconds:3600,
  material:'gold-dust',copper:2500,consume:true,inspect,apply});
module.exports=Object.freeze({...rule,spec(row,grant){
  return {...rule.spec(row),seconds:tier(grant?.rank??2).seconds};
},fixed,speak,move,support,physical,unique});
