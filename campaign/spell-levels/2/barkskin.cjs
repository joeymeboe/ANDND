'use strict';
// PHB 217. Do not replace the creature's equipment or permanent AC.
const {touch}=require('../shared/touch.cjs');
const {active}=require('../../spell-engine/conditions.cjs');
const rule=touch({id:'barkskin',level:2,material:{id:'oak-bark'}});
function armor(s,k,actual){
  if(!Number.isSafeInteger(actual))throw Error('Missing current armor class.');
  return active(s,k,rule.id)?Math.max(16,actual):actual;
}
module.exports=Object.freeze({...rule,armor});
