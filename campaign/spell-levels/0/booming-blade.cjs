'use strict';
// TCE 106. Movement uses the measured displacement of an approved leg.
// A forced step or teleport does not discharge the effect.
const {blade}=require('../../spell-engine/blades.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {check,sync}=require('../../spell-rulings/host.cjs');
const {ledger}=require('../shared/bonus.cjs');
const {step:move}=require('../../spell-world/movement.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const C=require('../../spell-engine/conditions.cjs');
const id='booming-blade';
function follow(s,c,d){
  const [target]=c.targets;
  if(!s.units[target].dead)s.effects.push({spell:id,rank:0,instance:c.instance,caster:c.actor,target,
    start:s.clock,until:null,concentration:false,expires:d.expires,count:d.count});
}
function clean(s){
  check(Number.isSafeInteger(s.turnNo));
  return {...s,effects:s.effects.filter(r=>r.spell!==id||r.expires>s.turnNo&&!s.units[r.target]?.dead)};
}
// One staged grid leg, never an independent movement grant. Only the host
// can distinguish a voluntary walk from a compelled use of movement.
function step(s,e,draw){
  sync(s,e);
  const u=s.units[e.actor];
  check(e.reviewed===true&&e.turn===s.turnNo&&u.place===e.place&&key(e.from)===key(u.position)&&
    !s.focusSave&&!s.review&&!s.pending&&!s.interrupt&&!s.pendingFall&&!s.turn.prompt&&
    ['walk','forced'].includes(e.kind)&&typeof e.voluntary==='boolean'&&
    distance(e.from,e.to)===5&&!u.dead&&(u.width??1)===1);
  if(e.kind==='walk')check(C.traits(s,e.actor).canMove);
  else check(!e.voluntary);
  const {world,events}=move(clean(s),restricted(s,u.place),{kind:e.kind,subject:e.actor,
    path:[e.to],feet:5,revision:s.revision});
  check(events.every(x=>x.reason==='stopped'));
  if(e.voluntary&&key(world.units[e.actor].position)===key(e.to)){
    const rows=world.effects.filter(r=>r.spell===id&&r.target===e.actor&&!r.suppressed&&C.inTime(world,r));
    if(rows.length){
      // Identical copies do not add. Resolve the most potent, most recent
      // qualifying copy. The same movement ends their common trigger.
      const r=rows.reduce((a,b)=>a.count>b.count?a:b);
      world.effects=world.effects.filter(x=>!rows.includes(x));
      const {rolls,die}=ledger(draw);
      const event={id:e.actor,spell:id,instance:r.instance,reason:'voluntary',rolls};
      damage(world,event,{type:'thunder',...dice(die,8,r.count)},{magical:true},die);
      events.push(event);
    }
  }
  return {world:require('../../spell-engine/links.cjs').reconcile(s,world),events};
}
module.exports=Object.freeze({...blade({id,type:'thunder',follow}),step,clean});
