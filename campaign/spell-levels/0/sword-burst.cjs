'use strict';
// TCE 115. The host measures all creatures around the caster, including
// allies and unseen creatures. The choice cannot select exceptions.
const {cantrip}=require('../../spell-engine/cantrips.cjs');
const {measured,victims}=require('../../spell-rulings/bursts.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const Saves=require('../../spell-engine/saves.cjs');
function select(s,q,scene,a){
  const origin=measured(s,q,scene,a);
  const cells=scene.cells.filter(p=>distance(p,origin)<=5);
  const {[q.actor]:caster,...units}=s.units;
  const rows=victims({...s,units},scene,a,origin,cells,'dex');
  return {ids:rows.map(x=>x.id),cover:rows.map(x=>x.cover),
    positions:[origin,...rows.map(x=>s.units[x.id].position)]};
}
function apply(s,c,selection,effect,draw,scene){
  return Saves.apply(s,s.last.choice,effect,selection,draw,scene);
}
module.exports=cantrip({id:'sword-burst',range:['radius','feet',5],components:'V',
  ability:'dex',type:'force',sides:6,select,apply});
