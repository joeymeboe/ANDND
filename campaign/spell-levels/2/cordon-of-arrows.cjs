'use strict';
// PHB p. 228. The measured stock is a separate physical requirement.
// A focus cannot create it. Unspent pieces stay on site when magic ends.
const {privateRule}=require('./silence.cjs');
const S=require('../../spell-world/surfaces.cjs');
const {check,stamp,sync,subject}=require('../../spell-rulings/host.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {save}=require('../../dm-spell-containment.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {ledger}=require('../shared/bonus.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='cordon-of-arrows';
function stock(s,k,serial,count){
  const u=subject(s,k);
  check(u.kind==='object'&&stamp(serial)&&u.instance===serial&&u.magical===false&&u.destroyed===false&&
    u.occupies===false&&['arrow','bolt'].includes(u.type)&&u.quantity===count&&count>0&&
    Object.values(s.units).filter(x=>x.instance===serial).length===1);
  return u;
}
const rule=privateRule({id,components:'VSM',material:'ammunition',focus:false,range:['point','feet',5],
  duration:['timed','hour',8],saves:['dexterity'],damageTypes:['piercing'],
  inspect(s,a,f,scene,{dc}){
    const center=f.aim(a.center),remaining=2*a.rank,u=stock(s,a.stock,a.serial,remaining);
    check(a.groundReviewed===true&&Number.isSafeInteger(dc)&&dc>0&&u.carriedBy===a.actor&&
      u.owner===a.actor&&u.place===f.place&&!u.heldBy&&!u.wornBy&&Array.isArray(a.exempt)&&
      new Set(a.exempt).size===a.exempt.length&&a.exempt.every(k=>subject(s,k).kind!=='object'&&scene.known(a.actor,k)));
    return {place:f.place,center,remaining,stock:a.stock,serial:u.instance,type:u.type,
      exempt:[...a.exempt],dc,created:s.turnNo};
  },
  apply(s,r,data){
    Object.assign(r,data,{anchor:true,entered:{},end:{}});
    const u=stock(s,r.stock,r.serial,r.remaining);
    u.carriedBy=null;u.position=S.point(r.center);
  }});
function possible(s,e){
  sync(s,e);
  const k=e.actor,u=subject(s,k);
  check(e.reviewed===true&&e.turn===s.turnNo&&Number.isSafeInteger(e.turn)&&
    !s.focusSave&&!s.pending&&!s.interrupt&&!s.pendingContacts&&!s.review&&!s.turn.prompt&&
    !u.dead&&u.kind!=='object'&&(u.width??1)===1);
  return s.effects.filter(r=>r.spell===id&&r.place===u.place&&!r.suppressed&&inTime(s,r)&&
    k!==r.caster&&!r.exempt.includes(k)&&r.created<=e.turn);
}
function fire(s,e,r,kind,draw,sceneFor){
  const k=e.actor,u=subject(s,k),object=stock(s,r.stock,r.serial,r.remaining),scene=sceneFor(s,k);
  check(r.instance===e.instance&&r[kind][k]!==e.turn&&object.place===r.place&&object.type===r.type&&
    !object.carriedBy&&!object.heldBy&&!object.wornBy&&S.same(object.position,r.center)&&
    scene.id===u.place&&scene.revision===s.revision);
  const ray=scene.ray(r.center,u.position,k);
  check(ray?.clear===true&&[0,2,5].includes(ray.cover));
  r[kind][k]=e.turn;
  r.remaining--;object.quantity--;
  if(!r.remaining){object.destroyed=true;s.effects=s.effects.filter(x=>x!==r)}
  const {rolls,die}=ledger(draw);
  const event={id:k,instance:r.instance,kind,remaining:r.remaining,rolls,
    save:save(s,scene,k,'dex',r.dc,ray.cover,die)};
  if(!event.save.passes)damage(s,event,{type:'piercing',...dice(die,6,1)},{magical:true,auraScene:scene},die);
  return event;
}
function step(s,e,draw,sceneFor){
  const k=e.actor,from=subject(s,k).position;
  const due=possible(s,e).filter(r=>distance(from,r.center)>30&&distance(e.to,r.center)<=30&&
    r.entered[k]!==e.turn);
  check(due.length<=1);
  const out=require('../../spell-engine/fields.cjs').step(s,e,draw,sceneFor);
  if(!due.length||!S.same(out.world.units[k].position,e.to))return out;
  check(!out.events.length&&!out.world.pendingContacts);
  const r=out.world.effects.find(x=>x.spell===id&&x.instance===due[0].instance);
  check(r);
  out.events.push(fire(out.world,e,r,'entered',draw,sceneFor));
  out.world=Links.reconcile(s,out.world);return out;
}
function end(s,e,draw,sceneFor){
  const k=e.actor,n=structuredClone(s);
  const rows=possible(n,e).filter(r=>distance(n.units[k].position,r.center)<=30&&r.end[k]!==e.turn);
  check(e.kind==='end'&&k===s.turn.active&&rows.length===1);
  const event=fire(n,e,rows[0],'end',draw,sceneFor);
  n.revision++;return {world:Links.reconcile(s,n),events:[event]};
}
module.exports=Object.freeze({...rule,step,end});
