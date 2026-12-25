// PHB 2014 pp. 204, 221. The primary must be seen. All other targets
// have an independent path from the primary and cannot repeat it.
'use strict';
const W=require('../../spell-world/targets.cjs');
function spec({rank}){
  if(rank!==6&&rank!==7)throw Error('Invalid Chain Lightning rank.');
  return {target:{kind:'either',range:150,min:1,max:rank-2,link:{from:'first',range:30,sight:false}},
    material:{id:'amber-wire-and-pins'},save:{ability:'dex',half:true},damage:{type:'lightning',count:10,sides:8}};
}
module.exports=Object.freeze({id:'chain-lightning',level:6,spec,bind:W.bind});
