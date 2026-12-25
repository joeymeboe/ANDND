// 2014 PHB p. 242. Damage depends on total character level. The world
// adapter is responsible for ignition on eligible unattended objects.
'use strict';
module.exports=Object.freeze({
  id:'fire-bolt',level:0,
  spec({rank,characterLevel}){
    if(rank!==0||!Number.isSafeInteger(characterLevel)||characterLevel<1||characterLevel>20)
      throw Error('Invalid Fire Bolt rank or level.');
    const count=1+Number(characterLevel>=5)+Number(characterLevel>=11)+Number(characterLevel>=17);
    return {target:{kind:'either',range:120,sight:false},hit:{type:'fire',count,sides:10}};
  }
});
