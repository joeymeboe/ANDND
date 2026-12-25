'use strict';
// PHB 227. The light follows the object. It is not an ignition source.
const {ceremony,check,Conditions}=require('../../dm-spell-ceremony.cjs');
const {object}=require('./arcane-lock.cjs');
const id='continual-flame';
function inspect(s,q,o,scene,frame){
  check(o.touch===true);
  return object(s,q,o,frame);
}
function apply(s,c,{target,object}){
  s.effects.push({spell:id,caster:c.actor,instance:c.instance,target,object,rank:c.rank,
    start:s.clock,until:null,concentration:false});
}
function light(s,k,covered){
  check(typeof covered==='boolean');
  const u=s.units[k];
  if(!u||covered||u.destroyed)return null;
  const r=s.effects.findLast(e=>e.spell===id&&e.target===k&&e.object===u.instance&&!e.suppressed&&Conditions.inTime(s,e));
  return r?{bright:20,dim:20,heat:false,instance:r.instance}:null;
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'action'],range:['point','touch',null],
  target:{kind:'object',range:5,sight:false},duration:['permanent',null,null],material:'ruby-dust',
  copper:5000,consume:true,inspect,apply}),light});
