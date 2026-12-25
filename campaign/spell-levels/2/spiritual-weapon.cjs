'use strict';
// PHB 278 (2014). One floating source per caster. The bonus action used
// to move it is not a new cast and cannot provide a second slot payment.
const {agent,check,coords,World,unit,Attacks,damage,distance,key,ray,step,follow}=require('../../dm-spell-agents.cjs');
const id='spiritual-weapon',level=2;
function spec(row){
  check(row.id===id&&row.level===level&&row.source==='phb'&&row.casting[0].join('/')==='1/bonus'&&
    row.components.join('')==='VS'&&row.range.join('/')==='point/feet/60'&&
    row.duration[0].join('/')==='timed/minute/1'&&!row.tags.includes('concentration')&&
    row.attack.join('/')==='M'&&row.damageTypes.join('/')==='force');
  return {local:true,target:{kind:'local'},focus:false,seconds:60,component:{verbal:true,somatic:true}};
}
function contact(s,scene,r,k){
  if(k===null)return null;
  const u=unit(s,scene,r.place,k);
  check(u.kind!=='object'&&scene.known(r.caster,k)===true&&distance(r.origin,u.position)<=5);
  const selection={ids:[k],cover:[ray(scene,r.origin,u.position,k).cover]};
  return {selection,observations:Attacks.validate(s,{actor:r.caster},selection)??null};
}
function measure(s,q,scene,a){
  check(q.targets.length<=1&&a.target===(q.targets[0]??null));
  const {point:origin}=World.bind(scene,q.actor,{kind:'point',range:60,sight:false},[],a.origin);
  return {origin,contact:contact(s,scene,{place:a.place,caster:q.actor,origin},a.target)};
}
function strike(s,scene,r,plan,die){
  if(!plan)return [];
  const hit=Attacks.attackOnly(s,{actor:r.caster},{attack:r.attack,ability:r.stat},plan.selection,die);
  if(hit.attack.passes)damage(s,scene,hit,die,'force',8,Math.floor(r.rank/2),r.modifier);
  return [hit];
}
function apply(s,scene,r,data,die){
  s.effects=s.effects.filter(t=>t.spell!==id||t.caster!==r.caster);
  Object.assign(r,{origin:data.origin,anchor:true,until:s.clock+60});
  s.effects.push(r);
  return strike(s,scene,r,data.contact,die);
}
function move(s,e,scene,draw){
  return follow(s,e,scene,id,'move','bonus',draw,(out,r,map,die)=>{
    check(r.caster===e.actor&&e.turn>r.turn&&key(e.origin)===key(r.origin)&&
      Array.isArray(e.path)&&e.path.length<=4&&(e.path.length||e.target!==null));
    let p=map.position(r.origin);
    for(const cell of e.path){
      const to=map.position(cell);
      check(step(out,map,r.place,p,to));p=to;
    }
    r.origin=coords(p);r.turn=e.turn;
    return strike(out,scene,r,contact(out,scene,r,e.target),die);
  });
}
module.exports=Object.freeze({...agent({id,level,range:60,focus:false,measure,apply}),spec,move});
