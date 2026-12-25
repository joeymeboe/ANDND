'use strict';
// PHB p. 267. Recheck all subjects before the ten-minute payment. Keep the
// shared roll, individual maxima and actual restored HP distinct.
const {isDeepStrictEqual:equal}=require('node:util');
const {ceremony,check,Conditions}=require('../../dm-spell-ceremony.cjs');
const {creature,dice}=require('../../dm-spell-instant.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const Beacon=require('../3/beacon-of-hope.cjs');
const Support=require('../../spell-support.cjs');
const id='prayer-of-healing';
function modifier(s,q){
  const p=s.casters[q.actor],grants=p.grants.filter(g=>g.id===q.id&&g.rank===q.rank&&
    g.provider===q.provider&&g.mode===q.mode);
  check(grants.length===1&&Number.isSafeInteger(grants[0].attack)&&Number.isSafeInteger(p.proficiency));
  return grants[0].attack-p.proficiency;
}
function inspect(s,q,o,scene,frame){
  check(equal(o.subjects,q.targets)&&scene.id===o.place&&scene.revision===s.revision&&
    !Conditions.traits(s,q.actor).blinded&&key(s.units[q.actor].position)===key(frame.positions[0]));
  const members=q.targets.map((k,i)=>{
    const u=creature(s,k);
    check(u.place===o.place&&Conditions.knownType(u.type)&&key(u.position)===key(frame.positions[i+1]));
    return {target:k,type:u.type};
  });
  return {members,positions:frame.positions,mod:modifier(s,q)};
}
function apply(s,c,{members,mod},die){
  const eligible=members.filter(x=>!['undead','construct'].includes(x.type));
  const maximum=Math.max(0,8*c.rank+mod);
  const rolled=eligible.some(x=>!Beacon.maximized(s,x.target))?
    Math.max(0,dice(die,8,c.rank,mod).sum):maximum;
  s.last.events=members.map(row=>{
    const id=row.target;
    if(!eligible.includes(row))return {id,immune:true};
    const amount=Beacon.amount(s,id,rolled,maximum);
    return {id,amount,restored:Support.restore(s,id,amount)};
  });
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[10,'minute'],components:'V',
  range:['point','feet',30],target:{kind:'creature',range:30,sight:true,max:6},inspect,apply}),modifier});
