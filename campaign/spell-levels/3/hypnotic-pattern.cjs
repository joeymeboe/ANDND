// PHB p. 252. Incapacitation and zero speed are derived by Conditions
// from this single charm link. Removing the charm ends both restrictions.
'use strict';
const {check,choice}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const id='hypnotic-pattern',level=3,feet=120;
function selection(s,q,a){
  return {spec:{kind:'point',range:feet,sight:false,area:{shape:'cube',size:30}},point:a.point};
}
function eligible(s,k,a){
  const o=choice(a.observers,k);
  check(typeof o.seesPattern==='boolean');
  return o.seesPattern;
}
module.exports=Object.freeze({id,level,feet,seconds:60,ability:'wis',condition:'charmed',
  components:'SM',material:{id:'pattern-material'},incapacitates:true,selection,eligible,
  wake:(s,e)=>H.wake(s,e,id),affected:(s,k)=>!!H.live(s,id,k)});
