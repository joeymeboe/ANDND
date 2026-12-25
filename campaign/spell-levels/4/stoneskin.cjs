'use strict';
// PHB 2014 p. 278. A source must be affirmatively nonmagical. Derive
// resistances for that source only, before grouping and rounding its damage.
const {touch}=require('../shared/touch.cjs');
const rule=touch({id:'stoneskin',level:4,material:{id:'diamond-dust',minCopper:10000,consume:true}});
function resist(s,recipient,magical){
  return magical===false&&rule.active(s,recipient)?['bludgeoning','piercing','slashing']:[];
}
module.exports=Object.freeze({...rule,resist});
