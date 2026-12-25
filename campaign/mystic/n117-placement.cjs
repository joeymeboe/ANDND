'use strict';
// Optional host overlay. An explicit list of measured, exposed endpoints
// is specific to one origin and viewer. Geometry alone never grants sight.
const {key,integer,check}=require('../rules-expansion/record.cjs');
const space=require('../spell-world/geometry.cjs');
const {validate,footprint,same,point,vacant:empty,pos}=require('./n147-footprint.cjs');
function available(layout,s,actor){
  const cells=footprint(layout,s,actor,60)?.empty??[];
  return cells.length>=2?cells:[];
}
function bind(layout){
  const ids=new Set();
  for(const r of layout.rooms){
    check(key(r.id)&&!ids.has(r.id));ids.add(r.id);
    const seen=new Set();
    for(const c of r.cells){
      check(point(c.position)&&typeof c.open==='boolean'&&!seen.has(space.key(c.position)));
      seen.add(space.key(c.position));
    }
    for(const v of r.views)check(key(v.actor)&&integer(v.revision,0,511)&&point(v.from)&&seen.has(space.key(v.from))&&
      Array.isArray(v.visible)&&v.visible.every(p=>point(p)&&seen.has(space.key(p))));
    validate(r);
  }
  function target(s,o,spec){
    if(o.target===o.actor)return;
    // The offer and current witness must agree. This adapter only
    // supports ordinary one-square touch and reach.
    const feet=['touch','reach'].includes(spec.range)?5:
      Number.isInteger(spec.range)?spec.range:10000;
    check(footprint(layout,s,o.actor,feet)?.creatures.includes(o.target));
  }
  function verify(s,o){
    const u=s.units[o.actor];
    if(o.event&&o.kind==='start'&&u?.controller){
      const c=s.seats[u.controller]?.concentration;
      check(c?.entities?.includes(o.actor)&&c.until>o.clock&&u.hp&&!u.dead&&!u.incapacitated&&
        s.units[u.controller]?.place===u.place&&integer(o.round,1,1000000)&&o.round>(u.lastRound??0));
    }
    if(o.event||o.mode!=='shadow-beasts')return;
    const legal=available(layout,s,o.actor);
    check(Array.isArray(o.cells)&&o.cells.length===2&&o.cells.every(c=>legal.some(p=>same(p,c.position))));
    // Existing effect also verifies the pair, distance, empty distinct cells,
    // clear sight, action, cost and concentration replacement.
  }
  // Mirror a transition the travel owner has already committed. This is
  // never a travel permission. A controlled group remains on its own map
  // until the effect ends, and cannot act through its absent controller.
  function arrive(s,o){
    const u=s.units[o.actor],to=layout.rooms.find(r=>r.id===o.to);
    check(!s.active&&!s.pending&&s.seats[o.actor]&&u.hp&&!u.dead&&!u.incapacitated&&o.accepted===true&&
      o.from===u.place&&o.to!==o.from&&same(o.origin,u.position)&&layout.rooms.some(r=>r.id===o.from)&&
      to?.cells.some(c=>c.open&&same(c.position,o.position))&&empty(s,o.to,o.position));
    u.place=o.to;u.position=pos(o.position);
    return {arrived:true};
  }
  function reconcile(s){
    if(s.active&&!Object.hasOwn(s.units,s.active))s.active=null;
    for(const [owner,seat] of Object.entries(s.seats)){
      const c=seat.concentration;
      if(!c?.entities)continue;
      c.entities=c.entities.filter(id=>{
        const u=s.units[id];
        check(u?.controller===owner);
        if(u.hp&&!u.dead)return true;
        if(id===s.active)s.active=null;
        delete s.units[id];return false;
      });
    }
  }
  return {target,verify,arrive,reconcile,footprint:(s,k,feet)=>footprint(layout,s,k,feet),available:(s,k)=>available(layout,s,k)};
}
module.exports={bind};
