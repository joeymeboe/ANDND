'use strict';
// PHB 2014 p. 265. The initial save can cause fear, never damage.
// Only a failed end-of-turn save rolls the psychic dice.
const id='phantasmal-killer',level=4;
function spec({rank}){
  if(!Number.isSafeInteger(rank)||rank<level||rank>7)throw Error('Invalid Phantasmal Killer rank.');
  return {target:{kind:'creature',range:120,sight:true},save:{ability:'wis',half:false},
    repeat:{condition:'frightened',seconds:60,damage:{type:'psychic',count:rank,sides:10}}};
}
module.exports=Object.freeze({id,level,spec});
