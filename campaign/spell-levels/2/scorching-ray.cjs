// 2014 PHB p. 273. Resolve separate ranged attacks in the chosen order.
'use strict';
module.exports=Object.freeze({
  id:'scorching-ray',level:2,
  spec({rank}){
    const count=rank+1;
    return {target:{kind:'either',range:120,sight:false,min:count,max:count,repeat:true},
      hit:{type:'fire',count:2,sides:6}};
  }
});
