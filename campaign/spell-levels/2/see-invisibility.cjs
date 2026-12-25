'use strict';
// PHB 2014 p. 274. These benefits apply only to the caster. Ethereal
// appearances do not create an attack target or a passage between planes.
const {timed,visible}=require('./darkvision.cjs');
const {text}=require('../../spell-rulings/knowledge.cjs');
const {traits}=require('../../spell-engine/conditions.cjs');
const rule=timed({id:'see-invisibility',material:{id:'talc-and-powdered-silver'}});
// Intended only as the perception exception on an otherwise visible ray
// in Greater Invisibility.view. Knowledge and attack modifiers stay separate.
function perceives(s,observer,subject){
  const u=s.units[observer],t=s.units[subject];
  return !!(u&&t&&u.place===t.place&&!u.dead&&!t.hidden&&rule.active(s,observer)&&!traits(s,observer).blinded);
}
function sight(s,k,f){
  if(!rule.active(s,k)||!visible(s,k,f)||!['invisible','ethereal'].includes(f.kind))return null;
  return {words:text(f.words),translucent:f.kind==='ethereal'};
}
module.exports=Object.freeze({...rule,perceives,sight});
