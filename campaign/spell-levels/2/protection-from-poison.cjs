'use strict';
// PHB p. 270. A poisoned condition alone does not identify a poison.
// The host classifies each active condition and attests caster knowledge.
const {ceremony,check,Conditions}=require('../../dm-spell-ceremony.cjs');
const {creature}=require('../../dm-spell-instant.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const id='protection-from-poison';
function inspect(s,q,o,scene,frame){
  const k=q.targets[0],u=creature(s,k);
  check(scene.id===o.place&&scene.revision===s.revision&&o.touch===true&&equal(o.subjects,q.targets)&&
    key(s.units[q.actor].position)===key(frame.positions[0])&&u.place===o.place&&
    key(u.position)===key(frame.positions[1])&&Array.isArray(o.afflictions));
  const candidates=Conditions.list(s,k).filter(c=>['poison','poisoned'].includes(c.kind));
  check(candidates.length===o.afflictions.length);
  for(const c of candidates){
    const a=o.afflictions.find(x=>x.id===c.id);
    check(Conditions.unique(s,k,c.id)&&a&&typeof a.poison==='boolean'&&typeof a.known==='boolean');
  }
  const eligible=o.afflictions.filter(x=>x.poison);
  if(o.neutralize!==undefined)check(eligible.some(x=>x.id===o.neutralize&&x.known));
  return {positions:frame.positions,pool:eligible.map(x=>x.id),selected:o.neutralize??null};
}
function apply(s,c,{pool,selected},die){
  const target=c.targets[0];
  const removed=selected??(pool.length>1?pool[die(pool.length)-1]:pool[0]??null);
  if(removed!==null)Conditions.remove(s,target,removed);
  s.last.events=[{id:target,removed}];
  s.effects.push({spell:id,caster:c.actor,target,rank:c.rank,instance:c.instance,
    start:s.clock,until:s.clock+3600,concentration:false});
}
const active=(s,k)=>Conditions.active(s,k,id);
const advantage=(s,k,againstPoison)=>Number(againstPoison===true&&active(s,k));
module.exports=Object.freeze({...ceremony({id,level:2,components:'VS',casting:[1,'action'],
  range:['point','touch',null],target:{kind:'creature',range:5,sight:false},
  duration:['timed','hour',1],seconds:3600,inspect,apply}),active,advantage});
