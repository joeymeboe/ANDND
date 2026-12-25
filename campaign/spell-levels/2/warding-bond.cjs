'use strict';
// PHB p. 287. Both platinum rings are retained. Each wearer is verified
// against the selected physical inventory row, never a combined valuation.
const {ceremony,check,Conditions}=require('../../dm-spell-ceremony.cjs');
const {creature}=require('../../dm-spell-instant.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='warding-bond';
const material={alternatives:[[{id:'platinum-ring',quantity:2,minCopper:5000,consume:false}]]};
function worn(s,caster,target,rings){
  return rings.length===2&&rings[0]!==rings[1]&&[caster,target].every((k,i)=>
    s.casters[caster]?.components.items.some(x=>x.id===rings[i]&&x.type==='platinum-ring'&&
      x.quantity===1&&x.owner===caster&&x.copper>=5000&&x.wornBy===k));
}
function inspect(s,q,o,scene,frame){
  const target=q.targets[0],u=creature(s,target),actor=creature(s,q.actor);
  check(o.touch===true&&o.target===target&&target!==q.actor&&u.willing===true&&
    scene.id===o.place&&scene.revision===s.revision&&u.place===o.place&&
    key(actor.position)===key(frame.positions[0])&&key(u.position)===key(frame.positions[1])&&
    Array.isArray(o.rings)&&worn(s,q.actor,target,o.rings));
  // Keep overlapping relay chains with the host. Recasting on either end
  // of an old bond retires it without allowing a reflected damage loop.
  const bonds=s.effects.filter(r=>r.spell===id&&Conditions.inTime(s,r));
  check(!bonds.some(r=>r.target===q.actor&&r.caster!==target));
  return {positions:frame.positions,target,rings:o.rings,
    prior:bonds.filter(r=>[r.target,r.caster].includes(target)).map(r=>r.instance)};
}
function apply(s,c,{target,rings}){
  s.effects=s.effects.filter(r=>r.spell!==id||r.target!==target&&r.caster!==target);
  s.effects.push({spell:id,caster:c.actor,target,instance:c.instance,rank:c.rank,rings,
    start:s.clock,until:s.clock+3600,concentration:false});
}
function intact(s,r){
  const a=s.units[r.caster],u=s.units[r.target];
  return !!(a&&u&&a.hp>0&&!a.dead&&a.place===u.place&&s.places?.[a.place]?.authorized===true&&
    a.position&&u.position&&distance(a.position,u.position)<=60&&
    worn(s,r.caster,r.target,r.rings)&&Conditions.inTime(s,r));
}
function active(s,k){
  return s.effects.find(r=>r.spell===id&&r.target===k&&!r.suppressed&&intact(s,r));
}
function partner(s,k){return active(s,k)?.caster??null}
function reconcile(s){
  s.effects=s.effects.filter(r=>r.spell!==id||intact(s,r));
  return s;
}
function dismiss(s,e){
  sync(s,e);
  const r=s.effects.find(x=>x.spell===id&&x.caster===e.actor&&x.instance===e.instance);
  check(r&&e.kind==='dismiss'&&e.reviewed===true&&s.turn.active===e.actor&&e.turn===s.turnNo&&
    Number.isSafeInteger(e.turn)&&!s.review&&!s.pending&&!s.interrupt&&!s.turn.prompt&&
    !s.pendingFortune&&!s.focusSave&&Conditions.traits(s,e.actor).canAct);
  const world=structuredClone(s);
  world.turn=Timing.use(s.turn,e.actor,'action',0);
  world.effects.splice(s.effects.indexOf(r),1);
  world.revision++;
  return require('../../spell-engine/links.cjs').reconcile(s,world);
}
const rule=ceremony({id,level:2,casting:[1,'action'],material,copper:10000,
  range:['point','touch',null],target:{kind:'creature',range:5,sight:false},
  duration:['timed','hour',1],seconds:3600,inspect,apply});
function bind(s,q,scene,plan,grant,debit){
  const frame=rule.bind(s,q,scene,plan,grant,debit);
  check(plan.method==='bundle'&&plan.items.length===2&&plan.items.every(x=>x.reserved===1&&
    frame.result.data.rings.includes(x.itemId)));
  return frame;
}
module.exports=Object.freeze({...rule,bind,active,partner,reconcile,dismiss});
