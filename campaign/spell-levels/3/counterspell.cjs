// PHB 2014 p. 228. The stack owner validates the perceived casting event,
// spends the reaction and grants once, and skips resolution if countered.
'use strict';
const Roll=require('../../spell-engine/rolls.cjs');
function check(ok){if(!ok)throw Error('Invalid counterspell.')}
function spec({rank}){
  check(Number.isSafeInteger(rank)&&rank>=3&&rank<=7);
  return {target:{kind:'creature',range:60,sight:true}};
}
function resolve({rank,incomingRank,mod,advantage=0,disadvantage=0,bonus=[]},draw){
  spec({rank});
  check(Number.isSafeInteger(incomingRank)&&incomingRank>=0&&incomingRank<=9);
  if(incomingRank<=rank)return {stopped:true,check:null};
  const roll=Roll.resolve({kind:'check',dc:10+incomingRank,mod,advantage,disadvantage,bonus},draw);
  return {stopped:roll.passes,check:roll};
}
module.exports=Object.freeze({id:'counterspell',level:3,spec,resolve});
