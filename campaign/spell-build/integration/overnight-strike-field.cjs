'use strict';
// One approved field segment for a strike, its possible interruption
// and a separate arrival. There is no travel, clock, extra target or turn.
const {isDeepStrictEqual:eq}=require('node:util');
const {check}=require('../../spell-rulings/host.cjs');
const {approved}=require('../../spell-world/arrivals.cjs');
const {adapt}=require('../../spell-world/scene.cjs');
const strike='steel-wind-strike',counter='counterspell';
function point(p){return [p.q,p.r,p.z]}
function verify(s,c){
  const k=s.turn.active,h=s.fieldHost;
  check(s.context==='field'&&h.actor===k&&c.measuredStrike===true&&c.worldArrivals===true&&
    !c.spellPages&&!c.houseProjection&&!c.ongoing&&
    (eq(c.eligibleIds,[strike])||eq([...c.eligibleIds].sort(),[counter,strike]))&&
    !s.pending&&!s.focusSave&&!s.pendingFall&&!s.pendingContacts&&!s.spellPath&&!s.travelPending&&
    !s.turn.prompt&&!s.turn.held?.[k]&&(!s.interrupt||s.interrupt.choice.id===strike));
  for(const t of ['hero','ally']){
    const m=h.members[t],u=s.units[t];
    check(m.status==='alive'&&m.place===u.place&&m.place===s.units[k].place&&
      eq(m.position,point(u.position))&&h.sheets[t].hp===u.hp&&!m.fallen&&!m.emerged&&!u.dead&&
      !u.mount&&!u.rider&&!s.controlled?.[t]);
  }
}
function project(s,n,cmd,c){
  verify(s,c);
  check(s.context===n.context&&eq(n.fieldHost,s.fieldHost)&&n.sceneStamp===s.sceneStamp&&
    n.clock===s.clock&&s.turn.active===n.turn.active&&
    eq(Object.keys(n.units),Object.keys(s.units)));
  const k=s.turn.active,h=structuredClone(s.fieldHost);
  if(cmd.kind==='boundary'&&cmd.key==='teleport'){
    check(s.steelWind&&s.localChoice.contactFree===true&&s.localChoice.arrivalReviewed===true);
    const v=adapt(s,c.geometryFor(s,k),k);
    check(eq(approved(s,n,cmd,v,c),[k]));
    h.members[k].position=point(n.units[k].position);
  }else{
    for(const [id,u] of Object.entries(s.units))check(u.place===n.units[id].place&&eq(u.position,n.units[id].position));
  }
  const out={...n,fieldHost:h};verify(out,c);return out;
}
function permitted(s,cmd,c){
  verify(s,c);
  if(s.interrupt)return ['consider','reconsider','counter','pass','expire'].includes(cmd.kind);
  if(s.steelWind)return cmd.kind==='boundary'&&['stay','teleport'].includes(cmd.key);
  return ['review','cancel','cast'].includes(cmd.kind);
}
module.exports={project,permitted,verify};
