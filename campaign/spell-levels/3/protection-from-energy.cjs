'use strict';
// PHB 2014 p. 270. One willing creature and one approved energy choice.
const {touch}=require('../shared/touch.cjs');
const {active}=require('./intellect-fortress.cjs');
const id='protection-from-energy';
const choices=Object.freeze(['acid','cold','fire','lightning','thunder']);
function select(s,recipient,decision){
  if(!choices.includes(decision))throw Error('Invalid energy type.');
  return {decision};
}
// Tied applications use the most recent live source. Keep the earlier link
// to resume when the later one ends or is suppressed.
function resist(s,target){
  const type=active(s,target,id)?.decision;
  return choices.includes(type)?[type]:[];
}
module.exports=Object.freeze({...touch({id,level:3,select}),choices,resist});
