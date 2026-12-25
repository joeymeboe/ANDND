'use strict';
// PHB p. 225. The GM approves the specific celestial and evaluates its
// alignment against each order. No order approval survives a change of actor.
const {ceremony,check}=require('../../dm-spell-ceremony.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const C=require('../../dm-spell-conjuration.cjs');
const id='conjure-celestial';
function inspect(s,q,o,scene){
  const rows=C.roster(s,q,o,scene,'celestial',{count:1,max:4,feet:90});
  check(q.rank===7&&o.selectionApproved===true&&rows[0].swarm===false&&
    key(q.point)===key(rows[0].position));
  return rows;
}
function apply(s,c,rows,draw){
  C.create(s,c,rows,draw);
  const u=s.units[rows[0].id];
  u.friendly=true;u.alliedToParty=true;
}
function command(s,e){
  check(e.spell===id&&e.alignmentReviewed===true&&e.consistent===true&&e.orderApproved===true);
  return C.command(s,e);
}
function finishGroup(s,e){
  const g=s.conjurations?.find(t=>t.spell===id&&t.instance===e.instance);
  check(g&&e.spell===id&&g.members.length===1&&e.detachApproved===true);
  const u=s.units[g.members[0]];
  check(!u.items?.length&&!u.rider&&!s.effects.some(t=>t.caster===g.members[0]||t.target===g.members[0]));
  return C.finish(s,e);
}
module.exports=Object.freeze({...ceremony({id,level:7,casting:[1,'minute'],range:['point','feet',90],
  target:{kind:'point',range:90,sight:true},components:'VS',duration:['timed','hour',1],
  seconds:3600,focus:true,inspect,apply}),command,finishGroup});
