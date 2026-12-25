'use strict';
// PHB 2014 p. 217. Each selected creature benefits independently after
// casting. A shared healing roll still applies normally to other creatures.
const {active,protection}=require('./intellect-fortress.cjs');
const id='beacon-of-hope';
function maximized(s,target){return !!active(s,target,id)}
function advantage(s,target,key){return (key==='wis'||key==='death')&&maximized(s,target)}
function amount(s,target,rolled,maximum){
  if(!Number.isSafeInteger(rolled)||!Number.isSafeInteger(maximum)||maximum<rolled)
    throw Error('Missing healing bounds.');
  return maximized(s,target)?maximum:rolled;
}
// Same ceiling as the shared grid query. No spell-specific target limit.
module.exports=Object.freeze({...protection({id,components:'VS',duration:['minute',1],max:()=>1e6}),
  advantage,maximized,amount});
