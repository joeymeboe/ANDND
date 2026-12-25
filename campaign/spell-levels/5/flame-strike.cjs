'use strict';
// PHB 2014 p. 242. The player selects one type to boost on an upcast.
// The shared resolver owns the common save, per-type defenses and payment.
function spec({rank,boost}){
  if(!Number.isInteger(rank)||rank<5||rank>7||
    (rank===5?boost!==undefined:!['fire','radiant'].includes(boost)))throw Error('Invalid Flame Strike choice.');
  return {
    target:{kind:'point',range:60,sight:false,area:{shape:'cylinder',size:10,height:40}},
    material:{id:'sulfur'},save:{ability:'dex',half:true},
    damage:['fire','radiant'].map(type=>({type,count:4+(type===boost?rank-5:0),sides:6}))
  };
}
module.exports=Object.freeze({id:'flame-strike',level:5,spec});
