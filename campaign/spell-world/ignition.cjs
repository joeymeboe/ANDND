// 2014 PHB pp. 241–242. Use the attacked object's authoritative state on
// the staged copy. No generic rule for fire damage, burn duration or damage.
'use strict';
function ignite(u){
  if(u?.kind!=='object'||u.flammable!==true||u.wornBy!==null||u.carriedBy!==null||
     u.burning!==false||u.destroyed)return false;
  u.burning=true;
  return true;
}
function onHit(spell,unit,event){
  if(spell==='fire-bolt'&&event?.attack?.passes===true&&ignite(unit))event.ignited=true;
}
module.exports={ignite,onHit};
