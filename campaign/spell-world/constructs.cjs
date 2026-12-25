'use strict';
// One approved, contact-free walking segment for a controlled body. The
// session supplies a reviewed order, the mover's own measured frame, the
// current initiative prompt and an explicit end of this offered turn.
const {check,subject,sync}=require('../spell-rulings/host.cjs');
const C=require('../spell-engine/controlled.cjs');
const Conditions=require('../spell-engine/conditions.cjs');
const Links=require('../spell-engine/links.cjs');
const Host=require('../dm-spell-constructs.cjs');
const {graph,key}=require('./geometry.cjs');
const {restricted}=require('./space.cjs');
const {step}=require('./movement.cjs');
const {ordinary}=require('./pending.cjs');
const id='animate-objects';
function frame(s,k,sceneFor){
  const u=s.units[k],w=sceneFor(s,k);
  check(w.actor===k&&w.id===u.place&&w.revision===s.revision&&w.known(k,k)&&
    w.entities.filter(x=>x.id===k&&key(x.position)===key(u.position)).length===1);
  return w;
}
function execute(s,e,sceneFor,draw){
  sync(s,e);
  const k=e.member,u=subject(s,k),g=s.animations?.[e.actor],c=s.controlled,a=c?.actors?.[k];
  const strike=e.kind==='strike',place=u.place;
  check(e.reviewed===true&&e.endTurn===true&&e.reactionsClear===true&&e.contactFree===true&&
    e.pathReviewed===true&&e.sensesReviewed===true&&e.place===place&&e.turn===s.turnNo&&
    !s.focusSave&&!s.pendingContacts&&!s.spellPath&&!s.travelPending&&ordinary(s)&&
    c?.round===e.round&&c.order[0]===k&&c.prompt?.target===k&&c.prompt.revision===s.revision&&
    a&&!a.dormant&&a.instance===e.instance&&a.caster===e.actor&&a.controller===e.controller&&
    g?.instance===e.instance&&s.clock<g.until&&Object.hasOwn(g.originals,k)&&
    u.owner===e.actor&&u.type==='construct'&&u.kind==='creature'&&!u.dead&&u.hp>0&&u.mode==='walk'&&
    (u.width??1)===1&&['tiny','small','medium'].includes(u.size)&&u.speed===30&&
    u.order?.permitted===true&&Conditions.traits(s,k).canMove&&
    Array.isArray(e.path)&&e.path.length>0&&e.path.length<=6&&key(e.from)===key(u.position));
  const links=s.effects.filter(r=>Conditions.inTime(s,r)&&!r.suppressed);
  check(links.some(r=>r.spell===id&&r.caster===e.actor&&r.instance===g.instance&&r.concentration)&&
    !links.some(r=>r.target===k||r.surface?.place===place||r.place===place&&r.spell!==id));
  // No unmeasured footprints, attached inventory or competing contact order.
  check(Object.values(s.units).every(v=>v.place!==place||
    (!['large','huge','gargantuan'].includes(v.size)||Number.isSafeInteger(v.width))&&
    ![v.heldBy,v.wornBy,v.carriedBy,v.rider,v.mount].includes(k)));
  check(!Object.values(s.areas??{}).some(t=>(!t.place||t.place===place)&&(t.onEntry||t.onStart||t.movable)));
  const geometry=restricted(s,place),map=graph(geometry),own=frame(s,k,sceneFor);
  const path=e.path.map(p=>map.position(p)),last=path.at(-1);
  check(path.every(p=>p.z===u.position.z&&own.knownPoint(k,p)));
  if(strike)check(u.order.kind==='attack'&&u.order.target===e.receiver);
  else check(e.kind==='move'&&u.order.kind==='move'&&u.order.place===place&&
    u.order.destination&&key(u.order.destination)===key(last));
  const input=structuredClone(s);
  input.areas??={};
  input.units[k].remaining=u.speed;
  const moved=step(input,geometry,{subject:k,kind:'walk',revision:s.revision,path});
  check(!moved.events.length&&key(moved.world.units[k].position)===key(last));
  const feet=u.speed-moved.world.units[k].remaining;
  // The measured walk and its one allowed continuation share the same
  // host revision. Never refresh a party member's movement or action.
  const staged=structuredClone(s);
  staged.units[k].position={...moved.world.units[k].position};
  const ownAfter=frame(staged,k,sceneFor);
  let out;
  if(strike)out=Host.strike(staged,e,ownAfter,draw);
  else{
    out=C.event(staged,{kind:'spend',target:k,controller:e.controller,caster:e.actor,
      revision:s.revision,instance:e.instance,reviewed:true});
    delete out.units[k].order;
    out.lastConstruct={kind:e.kind,actor:e.actor,member:k,instance:e.instance,round:e.round,rolls:[]};
    out=Links.reconcile(s,out);
  }
  out.lastConstruct.walk={from:{...u.position},to:{...last},feet};
  return out;
}
module.exports={execute};
