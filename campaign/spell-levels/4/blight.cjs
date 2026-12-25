'use strict';
// PHB 2014 p. 219. The shared save engine adjudicates creature type.
// Mundane plants require a different world subject, never a dummy creature.
const id='blight',level=4;
function spec({rank}){
  if(!Number.isSafeInteger(rank)||rank<level||rank>7)throw Error('Invalid Blight rank.');
  return {target:{kind:'creature',sight:true,range:30},save:{ability:'con',half:true},
    damage:{type:'necrotic',count:rank+4,sides:8}};
}
module.exports=Object.freeze({id,level,spec});
