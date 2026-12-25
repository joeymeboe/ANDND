'use strict';
// PHB 2014 p. 219. Bind the chosen sense to each recipient. A later save,
// cure or dispel removes only that creature's link.
const {isDeepStrictEqual:equal}=require('node:util');
const {named,creature,series,World,Conditions}=require('../../dm-spell-instant.cjs');
const {check,subject,choice}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {hash}=require('../../spell-world/surfaces.cjs');
const Purity=require('../4/aura-of-purity.cjs');
const Circle=require('../5/circle-of-power.cjs');
const id='blindness-deafness',level=2,seconds=60;
function target(rank){
  check(Number.isSafeInteger(rank)&&rank>=level&&rank<=7);
  return {kind:'creature',sight:true,range:30,max:rank-1};
}
function spec(row,grant){
  check(row.id===id&&row.level===level&&row.components.join('')==='V'&&
    equal(row.range,['point','feet',30])&&equal(row.casting,[[1,'action']])&&
    equal(row.duration,[['timed','minute',1]])&&!row.tags.includes('concentration')&&
    equal(row.saves,['constitution'])&&row.tags.includes('higher-slot'));
  return {local:true,component:{verbal:true,somatic:false},focus:false,seconds,target:target(grant?.rank??level)};
}
function inspect(s,q,scene,dc){
  const a=named(s,q),actor=subject(s,q.actor);
  check(q.id===id&&s.turn.active===q.actor&&!Conditions.traits(s,q.actor).blinded&&
    scene.revision===s.revision&&scene.id===actor.place&&a.place===actor.place&&
    equal(a.subjects,q.targets)&&a.modes&&Object.keys(a.modes).length===q.targets.length&&
    ['point','condition','ready'].every(k=>!Object.hasOwn(q,k))&&Number.isSafeInteger(dc)&&dc>0&&
    Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+seconds));
  const frame=World.bind(scene,q.actor,target(q.rank),q.targets);
  check(key(actor.position)===key(frame.positions[0]));
  const facts=q.targets.map((k,i)=>{
    const t=creature(s,k,'con'),mode=choice(a.modes,k);
    check(t.place===actor.place&&key(t.position)===key(frame.positions[i+1])&&
      (mode==='blind'||mode==='deaf')&&Array.isArray(t.conditionImmunities)&&
      !s.effects.some(r=>r.spell===id&&r.target===k&&Conditions.inTime(s,r)));
    const condition=mode==='blind'?'blinded':'deafened';
    const immune=Conditions.immunities(s,k).has(condition)||Conditions.prevents(s,k,condition,true);
    const advantage=Circle.advantage(s,scene,k,true)||Purity.advantage(s,scene,k,[condition]);
    return {k,condition,immune,advantage};
  });
  const seal=hash([a,q.decision,dc,s.clock,s.units,s.effects,frame.positions,facts]);
  return {result:{ids:[...q.targets],dc,seal},facts};
}
function bind(s,q,scene,components,grant,debit){
  check(s.revision===q.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
  return {result:inspect(s,q,scene,grant.dc).result};
}
function finish(before,after,scene,result,draw){
  const c=completed(before,after);
  check(c?.id===id&&!after.last.local&&before.sceneStamp===after.sceneStamp&&
    before.clock===after.clock&&equal(before.units,after.units));
  const {facts,result:bound}=inspect(before,after.last.choice,scene,result.dc);
  check(equal(result,bound));
  const n=structuredClone(after),die=series(n.last.rolls,draw);
  n.last.events=facts.map(({k,condition,immune})=>{
    const {save}=Circle.save(n,{...scene,revision:n.revision},k,
      {key:'con',dc:result.dc,cover:0,magical:true,half:false,causes:[condition]},die);
    if(save.passes||immune)return {id:k,save,immune};
    const conditionId=id+'-'+c.instance+'-'+k;
    n.effects.push({spell:id,target:k,caster:c.actor,instance:c.instance,rank:c.rank,
      concentration:false,start:n.clock,until:n.clock+seconds,dc:result.dc,ability:'con',condition,conditionId});
    check(Conditions.unique(n,k,conditionId));
    return {id:k,save,conditionId};
  });
  n.last.local={id,instance:c.instance};
  return n;
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
