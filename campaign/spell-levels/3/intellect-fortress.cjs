'use strict';
// Shared 30-foot group protection. Derive the recipients once at the
// paid boundary. Leaving the original area does not end the protection.
const {isDeepStrictEqual:equal}=require('node:util');
const {completed}=require('../../spell-engine/completion.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const World=require('../../spell-world/targets.cjs');
function check(ok){if(!ok)throw Error('Unavailable protection.')}
function active(s,target,spell){
  return s.effects.findLast(e=>e.target===target&&e.spell===spell&&!e.suppressed&&inTime(s,e));
}
function protection({id,components,duration,material,ritual=false,focus=true,
  sight=false,willing=false,max,cluster,self=false}){
  const level=3,[time,count]=duration,seconds=count*(time==='minute'?60:3600);
  const range=30;
  function target(rank){
    check(Number.isSafeInteger(rank)&&rank>=level&&rank<=7);
    return {kind:'creature',range,sight,max:max(rank)};
  }
  function spec(row,grant){
    check(row.id===id&&row.level===level&&row.components.join('')===components&&
      !row.costCp&&!row.consumes&&equal(row.casting,[[1,'action']])&&
      equal(row.range,['point','feet',range])&&
      equal(row.duration,[['timed',time,count]])&&row.tags.includes('concentration')===focus&&
      row.tags.includes('ritual')===ritual);
    const component={verbal:true,somatic:components.includes('S')};
    if(material)component.material={id:material};
    return {local:true,component,focus,seconds,target:target(grant?.rank??level)};
  }
  function inspect(s,q,scene){
    check(q.id===id&&!Object.hasOwn(q,'condition')&&!Object.hasOwn(q,'point')&&
      !Object.hasOwn(q,'decision')&&
      Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+seconds));
    const selection=target(q.rank);
    // Intellect Fortress allows the caster explicitly. Keep the usual
    // clear path and knowledge checks, even when self-sight is unnecessary.
    const exception=self&&q.targets.includes(q.actor);
    if(exception)selection.sight=false;
    const binding=World.bind(scene,q.actor,selection,q.targets);
    const [origin,...points]=binding.positions;
    for(const [i,key] of binding.result.ids.entries()){
      const unit=s.units[key];
      check(unit&&!unit.dead&&unit.kind!=='object');
      if(self&&key===q.actor)continue;
      if(willing)check(unit.willing===true);
      if(exception&&sight)check(scene.ray(origin,points[i],key).visible===true);
    }
    if(cluster)cluster(points);
    binding.result.start=s.clock;
    return binding;
  }
  function bind(s,q,scene,components,grant,debit){
    check(q.actor===s.turn.active&&q.revision===s.revision&&grant.id===id&&
      grant.rank===q.rank&&grant.pool===debit.pool);
    return inspect(s,q,scene);
  }
  function finish(before,after,scene,result){
    const link=completed(before,after);
    if(!link)return after;
    const {actor,rank,instance,targets}=link;
    check(link.id===id&&!after.last.local&&equal(inspect(after,after.last.choice,scene).result,result)&&
      (!focus||!after.effects.some(e=>e.caster===actor&&e.concentration&&inTime(after,e))));
    const links=targets.map(recipient=>({
      spell:id,target:recipient,caster:actor,rank,instance,concentration:focus,
      start:after.clock,until:after.clock+seconds
    }));
    return {...after,effects:[...after.effects,...links],last:{...after.last,local:{id,instance}}};
  }
  return {id,level,kind:'local-effect',spec,bind,finish};
}

// Tasha's Cauldron of Everything p. 107. Every pair must fit the cluster,
// even when both creatures are separately within range of the caster.
const id='intellect-fortress';
function cluster(points){
  for(const [i,p] of points.entries())for(const other of points.slice(i+1)){
    if(distance(p,other)>30)throw Error('Intellect Fortress targets too far apart.');
  }
}
function resist(s,target){return active(s,target,id)?['psychic']:[]}
function advantage(s,target,key){return ['int','wis','cha'].includes(key)&&!!active(s,target,id)}
module.exports=Object.freeze({...protection({id,components:'V',duration:['hour',1],self:true,
  sight:true,willing:true,max:rank=>rank-2,cluster}),resist,advantage,active,protection});
