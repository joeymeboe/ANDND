'use strict';
// PHB p. 242. The blade sheds light only while present. The caller
// combines this contribution with other light, cover and magical darkness.
const {blade}=require('./shadow-blade.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const S=require('../../spell-world/surfaces.cjs');
const id='flame-blade';
function light(s,k,scene,p){
  const u=subject(s,k);
  check(scene.revision===s.revision&&scene.id===u.place&&S.has(scene.cells,p)&&S.has(scene.cells,u.position));
  if(!s.effects.some(r=>r.spell===id&&r.caster===k&&r.reservesHand&&!r.suppressed&&inTime(s,r)))return 'none';
  const d=distance(u.position,p);
  if(d>20||scene.ray(u.position,p)?.clear!==true)return 'none';
  return d<=10?'bright':'dim';
}
module.exports=Object.freeze({...blade(id),light});
