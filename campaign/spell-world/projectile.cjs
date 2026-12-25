'use strict';
// One host-reviewed loose object on an isolated encounter frame. This is
// deliberately separate from scenery and from creature movement authority.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,subject,stamp,valid}=require('../spell-rulings/host.cjs');
const {ordinary}=require('./pending.cjs');
const {key}=require('./geometry.cjs');
const id='catapult';
function pin(s,k){
 const u=subject(s,k);
 check(valid(k)&&u.kind==='object'&&u.occupies===false&&!u.hidden&&!u.invisible&&!u.dead&&
  u.heldBy===null&&u.carriedBy===null&&u.wornBy===null&&u.secured===false&&
  u.simpleDamage===true&&stamp(u.instance)&&[u.hp,u.maxHp].every(Number.isSafeInteger)&&
  u.maxHp>0&&u.hp>=0&&u.hp<=u.maxHp&&!!u.destroyed===(u.hp===0)&&
  [u.position.q,u.position.r,u.position.z].every(Number.isSafeInteger));
 return {id:k,instance:u.instance,place:u.place,position:{...u.position},hp:u.hp,destroyed:!!u.destroyed};
}
function aligned(s,f){
 const p=f.projectilePin,k=p.id;
 check(!f.staticProps&&!Object.hasOwn(f.units,k)&&!Object.hasOwn(s.casters,k)&&p.place===f.source&&
  equal(p,pin(s,k)));
}
function frame(s,base,g,k){
 check(!base.projectilePin&&!base.staticProps);
 const E=require('./encounter.cjs');
 const {staticProps,...f}=E.withProps(s,base,g);
 check(equal(Object.keys(staticProps),[k]));
 f.projectilePin=pin(s,k);
 E.attach(s,f);
 return f;
}
function eligible(s,actor,a,scene){
 const f=s.encounter,p=f.projectilePin;
 if(!p||p.destroyed||a.subjects.length!==1||a.subjects[0]!==p.id||a.instance!==p.instance||
   !equal(a.from,p.position)||!Array.isArray(a.path)||!a.path.length||a.path.length>18||
   !a.path.every(cell=>cell&&scene.knownPoint(actor,cell))||!scene.knownPoint(actor,p.position)||
   a.contactFree!==true||a.landingReviewed!==true||!equal(a.landing,a.path.at(-1))||
   !ordinary(s)||s.pendingContacts||s.spellPath||s.travelPending||s.pendingFall||s.focusSave||
   s.interrupt||s.turn.prompt||s.places[p.place]?.authorized!==true||
   Object.values(s.areas??{}).some(x=>!x.place||x.place===p.place)||
   Object.values(s.wards??{}).some(x=>x.place===p.place)||
   Object.values(s.shelters??{}).some(x=>x.place===p.place)||
   s.effects.some(x=>x.surface||x.spell==='antilife-shell')||
   Object.values(s.units).some(u=>[u.carriedBy,u.wornBy,u.heldBy].includes(p.id)))return false;
 // No concealed collision, linked inventory or extra occupant. This route
 // supports a single measured creature only at the final reviewed cell.
 const hits=scene.entities.filter(v=>v.id!==p.id&&a.path.some(t=>key(t)===key(v.position)));
 return hits.length===1&&hits[0].kind==='creature'&&hits[0].id!==actor&&
  !hits[0].dead&&scene.known(actor,hits[0].id)&&!!f.units[hits[0].id]&&
  equal(hits[0].position,a.landing);
}
function project(s,n,cmd,opts,f){
 const {choice:q,ticket}=s.review,actor=s.turn.active,p=f.projectilePin;
 check(cmd.kind==='cast'&&opts.projectile===true&&p&&!p.destroyed&&
  opts.worldArrivals===true&&q.actor===actor&&q.id===id&&q.provider==='class'&&
  q.mode==='slot'&&q.trigger===null&&!q.ready&&Number.isInteger(q.rank)&&q.rank>=1&&q.rank<=7&&
  equal(q.targets,[p.id])&&equal(cmd.ticket,ticket)&&equal(n.last?.choice,q)&&
  n.last.local?.id===id&&n.last.local.instance===n.revision&&Array.isArray(n.last.rolls)&&
  s.spellLedger&&n.spellLedger.balances[actor].serial===s.spellLedger.balances[actor].serial+1&&
  !n.pending&&!n.interrupt&&!n.pendingFall&&!n.pendingContacts&&!n.spellPath&&!n.travelPending&&ordinary(n));
 // Exact engine replay also rechecks the path, scene, permission, roll
 // sequence, damage to both parties, class slot and observer.
 let i=0;
 const exact=require('../spell-session.cjs').create(opts).execute(s,cmd,sides=>{
  const r=n.last.rolls[i++];check(r&&r.sides===sides&&Number.isSafeInteger(r.value)&&r.value>0&&r.value<=sides);
  return r.value;
 });
 check(i===n.last.rolls.length&&equal(exact,n));
 for(const [k,u] of Object.entries(s.units)){
  const v=subject(n,k);
  check(u.place===v.place&&u.instance===v.instance&&u.heldBy===v.heldBy&&
   u.carriedBy===v.carriedBy&&u.wornBy===v.wornBy&&(k===p.id||equal(u.position,v.position)));
 }
 const next=pin(n,p.id);
 check(!equal(p.position,next.position)&&next.instance===p.instance&&next.hp<=p.hp);
 f.projectilePin=next;
}
module.exports={frame,aligned,eligible,project};
