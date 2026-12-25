// PHB 2014 p. 221. One shared necrotic roll, no propagation through a
// blocked ray. Powdered black pearl has a price and is retained.
'use strict';
const {bind}=require('../../spell-world/targets.cjs');
function spec({rank}){
  if(rank!==6&&rank!==7)throw Error('Invalid Circle of Death rank.');
  return {target:{kind:'point',range:150,sight:false,area:{shape:'sphere',size:60}},
    material:{id:'black-pearl-powder',minCopper:50000,consume:false},save:{ability:'con',half:true},
    damage:{type:'necrotic',count:8+2*(rank-6),sides:6}};
}
module.exports=Object.freeze({id:'circle-of-death',level:6,spec,bind});
