'use strict';
// PHB 238. Host measurements cover hearing and combat, independently
// for every visible recipient. The narration never learns a hidden list.
const {isDeepStrictEqual:equal}=require('node:util');
const {agent,Conditions,World,unit,check,integer,save}=require('../../dm-spell-agents.cjs');
const {choice}=require('../../spell-rulings/host.cjs');
const {localSenses}=require('../../spell-rulings/knowledge.cjs');
const {reviewed}=require('../../spell-rulings/influence.cjs');
const Links=require('../../spell-engine/links.cjs');
// Keep the shared paid-action and sealed choice contract for unusual
// component, range and duration combinations in this set of local spells.
function privateAction({id,range,components,material,focus,duration,measure,apply}){
  const level=2,seconds=duration[2]*(duration[1]==='hour'?3600:60);
  const base=agent({id,level,focus,measure,apply(s,scene,r,d,die){
    r.until=s.clock+seconds;check(integer(r.until));
    return apply(s,scene,r,d,die);
  }});
  function spec(row){
    check(row.id===id&&row.level===level&&equal(row.casting,[[1,'action']])&&
      equal(row.duration,[duration])&&equal(row.range,range)&&row.components.join('')===components&&
      row.tags.includes('concentration')===focus&&!row.consumes&&!row.costCp&&components.includes('M')===!!material);
    const component={verbal:components.includes('V'),somatic:components.includes('S')};
    if(material)component.material={id:material};
    return {local:true,component,target:{kind:'local'},focus,seconds};
  }
  return {...base,spec};
}
const id='enthrall';
function measure(s,q,scene,a){
  check(!localSenses(s,q.actor).blinded&&Conditions.traits(s,q.actor).canSpeak);
  const {result}=World.bind(scene,q.actor,{kind:'creature',range:60,sight:true,max:scene.entities.length},q.targets);
  return result.ids.map(k=>{
    const u=unit(s,scene,a.place,k),o=choice(a.listeners,k);
    const immune=Conditions.immunities(s,k).has('charmed');
    check(o.hears===true&&!localSenses(s,k).deafened&&typeof o.fighting==='boolean'&&
      (immune||integer(u.saves?.wis)));
    return {k,immune,fighting:o.fighting};
  });
}
function apply(s,scene,r,people,die){
  return people.map(({k,immune,fighting})=>{
    const u=s.units[k],wis=u.saveModifiers?.wis;
    const state=fighting?{...s,units:{...s.units,[k]:{...u,saveModifiers:{...u.saveModifiers,
      wis:{...wis,advantage:(wis?.advantage??0)+1}}}}}:s;
    const test=immune?{passes:true,automatic:true}:save(state,scene,k,'wis',r.dc,0,die);
    if(!test.passes)s.effects.push({...r,target:k});
    return {id:k,save:test};
  });
}
function speaking(s,k){
  const t=Conditions.traits(s,k);
  return !t.incapacitated&&t.canSpeak&&s.casters[k].components.canSpeak!==false;
}
// For a Wisdom (Perception) check only. Host also dispatches loss as
// soon as speech or hearing stops, so a later recovery cannot revive it.
function perception(s,k,subject){
  return Number(!s.units[k].dead&&!localSenses(s,k).deafened&&s.effects.some(r=>r.spell===id&&r.target===k&&
    r.caster!==subject&&!r.suppressed&&Conditions.inTime(s,r)&&speaking(s,r.caster)));
}
function loss(s,e){
  reviewed(s,e);
  check(!s.focusSave&&e.kind==='loss'&&integer(e.instance));
  const all=e.actor===e.caster&&!speaking(s,e.caster);
  check(all||e.hears===false||s.units[e.actor].dead||localSenses(s,e.actor).deafened);
  const out=structuredClone(s);
  out.effects=out.effects.filter(r=>!(r.spell===id&&r.instance===e.instance&&r.caster===e.caster&&
    (all||r.target===e.actor)&&Conditions.inTime(s,r)));
  check(out.effects.length<s.effects.length);
  out.revision++;
  return Links.reconcile(s,out);
}
module.exports=Object.freeze({...privateAction({id,range:['point','feet',60],components:'VS',focus:false,
  duration:['timed','minute',1],measure,apply}),perception,loss,privateAction});
