'use strict';
// PHB 211. Each recipient uses only its strongest active increase. Keep
// the applied amount separate from later damage, healing and other maxima.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,World,creature,Conditions}=require('../../dm-spell-instant.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const id='aid',level=2,seconds=28800;
const target={kind:'creature',range:30,sight:false,max:3};
function spec(row){
  check(row.id===id&&row.level===level&&equal(row.casting,[[1,'action']])&&
    equal(row.range,['point','feet',30])&&equal(row.duration,[['timed','hour',8]])&&
    row.components.join('')==='VSM'&&!row.tags.includes('concentration'));
  return {local:true,component:{verbal:true,somatic:true,material:{id:'white-cloth'}},target,focus:false,seconds};
}
function measure(s,q,scene){
  check(q.id===id&&Number.isSafeInteger(q.rank)&&q.rank>=2&&q.rank<=7&&
    Number.isSafeInteger(s.clock+seconds)&&!Object.hasOwn(q,'condition'));
  const {positions}=World.bind(scene,q.actor,target,q.targets);
  const members=q.targets.map(k=>{
    const {hp,maxHp}=creature(s,k);
    check(hp>=0&&hp<=maxHp&&maxHp>0&&Number.isSafeInteger(maxHp+30));
    return {hp,maxHp,prior:s.aidApplied?.[k]??0};
  });
  return {ids:q.targets.slice(),positions,members,start:s.clock};
}
function bind(s,q,scene,components,grant,debit){
  check(grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
  return {result:measure(s,q,scene)};
}
function finish(before,after,scene,result){
  const c=completed(before,after);
  check(c?.id===id&&!after.last.local&&equal(result,measure(before,after.last.choice,scene)));
  const out=structuredClone(after);
  for(const k of c.targets)out.effects.push({spell:id,target:k,caster:c.actor,instance:c.instance,
    rank:c.rank,concentration:false,start:out.clock,until:out.clock+seconds});
  out.last.local={id,instance:c.instance};
  return out;
}
// Called only on staged states, after the expiry, suppression or dispel
// transaction. No additional healing roll, damage event or death failure.
function adjust(s){
  const next=new Map(),prior=s.aidApplied??{};
  for(const r of s.effects){
    if(r.spell!==id||r.suppressed||!Conditions.inTime(s,r))continue;
    check(Number.isSafeInteger(r.rank)&&r.rank>=2&&r.rank<=7&&!r.concentration);
    next.set(r.target,Math.max(next.get(r.target)??0,(r.rank-1)*5));
  }
  for(const k of new Set([...Object.keys(prior),...next.keys()])){
    const delta=(next.get(k)??0)-(prior[k]??0);
    if(!delta)continue;
    const u=s.units[k];
    check(u&&Number.isSafeInteger(u.maxHp+delta)&&u.maxHp+delta>0);
    u.maxHp+=delta;
    const previous=u.hp;
    if(!u.dead)u.hp=Math.max(0,Math.min(u.maxHp,u.hp+delta));
    if(!previous&&u.hp&&u.deathSaves)u.deathSaves={success:0,failure:0};
    if(previous&&!u.hp&&s.casters[k])require('../../spell-focus.cjs').release(s,k);
  }
  if(next.size)s.aidApplied=Object.fromEntries(next);
  else delete s.aidApplied;
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,bind,finish,adjust});
