// XGE p. 151. Only the host can establish who is fighting each creature,
// who counts as a companion, or whether an act was harmful.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const World=require('../../spell-world/targets.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {check,subject,stamp,sync}=require('../../spell-rulings/host.cjs');
const id='charm-monster',level=4,seconds=3600;
function target(rank){
  check(Number.isSafeInteger(rank)&&rank>=level&&rank<=7);
  return {kind:'creature',range:30,sight:true,max:rank-3};
}
function spec(row,grant){
  check(row.id===id&&row.level===level&&row.components.join('')==='VS'&&
    !row.tags.includes('concentration')&&equal(row.duration,[['timed','hour',1]])&&
    equal(row.casting,[[1,'action']])&&equal(row.saves,['wisdom'])&&equal(row.range,['point','feet',30]));
  return {local:true,focus:false,seconds,target:target(grant?.rank??level),component:{verbal:true,somatic:true}};
}
function measure(s,q,scene,dc){
  const combat=s.charmCombat;
  // The stamped report refers to the original choice, including when
  // the host is now closing a reaction window at a later revision.
  check(combat?.actor===q.actor&&combat.revision===q.revision&&stamp(combat.stamp)&&
    combat.stamp===s.sceneStamp&&combat.fighting&&Number.isSafeInteger(dc)&&dc>0&&
    q.id===id&&!Object.hasOwn(q,'condition')&&Number.isSafeInteger(s.clock)&&
    s.clock>=0&&Number.isSafeInteger(s.clock+seconds));
  const bound=World.bind(scene,q.actor,target(q.rank),q.targets);
  const points=bound.positions.slice(1);
  const facts=bound.result.ids.map((key,i)=>{
    const unit=subject(s,key);
    check(unit.kind!=='object'&&!unit.dead&&Array.isArray(unit.conditionImmunities)&&
      Number.isSafeInteger(unit.saves?.wis)&&Object.hasOwn(combat.fighting,key)&&
      typeof combat.fighting[key]==='boolean');
    for(const p of points.slice(i+1))check(distance(points[i],p)<=30);
    // Same-spell overlap needs a separate precedence ruling.
    check(!s.effects.some(e=>e.spell===id&&e.target===key&&Conditions.inTime(s,e)));
    return {fighting:combat.fighting[key],immune:Conditions.immunities(s,key).has('charmed')};
  });
  Object.assign(bound.result,{facts,dc,positions:bound.positions,stamp:combat.stamp,start:s.clock});
  return bound;
}
function bind(s,q,scene,components,grant,debit){
  check(q.revision===s.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
  return measure(s,q,scene,grant.dc);
}
function finish(before,after,scene,result,draw){
  const cast=completed(before,after);
  check(cast?.id===id&&!after.last.local&&equal(result,measure(before,after.last.choice,scene,result.dc).result));
  const {actor:caster,rank,instance}=cast;
  const {save}=require('../../spell-engine/saves.cjs');
  const out=structuredClone(after),rolls=out.last.rolls;
  const die=sides=>{
    const value=draw(sides,rolls.length);
    check(Number.isInteger(value)&&value>=1&&value<=sides);
    rolls.push({sides,value});return value;
  };
  out.last.events=cast.targets.map((target,i)=>{
    const {fighting,immune}=result.facts[i];
    // Add the situational advantage to a projection for this save only,
    // so cancellation and existing bonuses still use the common resolver.
    const u=out.units[target],wis=u.saveModifiers?.wis??{};
    const modifiers={...u.saveModifiers,wis:{...wis,advantage:(wis.advantage??0)+Number(fighting)}};
    const view={...out,units:{...out.units,[target]:{...u,saveModifiers:modifiers}}};
    const e={id:target,save:save(view,target,'wis',result.dc,0,die)};
    if(e.save.passes)return e;
    if(immune)return {...e,immune:true};
    e.conditionId=id+'-'+instance+'-'+target;
    out.effects.push({spell:id,caster,instance,rank,target,start:out.clock,until:out.clock+seconds,
      concentration:false,condition:'charmed',conditionId:e.conditionId});
    (out.charmHistory??=[]).push({observer:target,caster,instance});
    return e;
  });
  out.last.local={id,instance};
  return out;
}
// The following readers are host-only. Never project a list of recipients,
// private caster IDs or combat facts into an ability label.
function friendly(s,target,caster){
  const active=Conditions.list(s,target);
  return s.effects.some(e=>e.spell===id&&e.target===target&&e.caster===caster&&
    active.some(c=>c.id===e.conditionId&&c.kind==='charmed'));
}
function remembered(s,observer){
  subject(s,observer);
  return (s.charmHistory??[]).filter(row=>row.observer===observer&&
    !s.effects.some(e=>e.spell===id&&e.target===observer&&e.instance===row.instance&&
      e.caster===row.caster&&Conditions.inTime(s,e))).map(({caster,instance})=>({caster,instance}));
}
// Consume a single private, adjudicated event. Harm need not be HP loss.
// An unrelated source or a harmless action leaves the remaining hour intact.
function harm(s){
  const e=s.charmHarm;
  check(e&&typeof e.harmful==='boolean'&&typeof e.companion==='boolean');
  sync(s,e);
  subject(s,e.target);subject(s,e.caster);
  const source=s.effects.find(x=>x.spell===id&&x.instance===e.instance&&x.caster===e.caster&&
    x.target===e.target&&Conditions.inTime(s,x));
  check(source);
  const next=structuredClone(s);
  if(e.harmful&&(e.actor===e.caster||e.companion))Conditions.remove(next,e.target,source.conditionId);
  delete next.charmHarm;
  next.revision++;
  return next;
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,bind,finish,friendly,remembered,harm});
