'use strict';
// PHB 2014 p. 216. The four B2 spells keep a single source link. Never
// persist a list of recipients or infer a new cast when the caster moves.
const {isDeepStrictEqual:equal}=require('node:util');
const {completed}=require('../../spell-engine/completion.cjs');
const {inTime,traits}=require('../../spell-engine/conditions.cjs');
const {healTarget}=require('../../spell-engine/rolls.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const World=require('../../spell-world/targets.cjs');
const check=ok=>{if(!ok)throw Error('Unavailable aura.')};
function measured(s,scene,id){
  const unit=s.units[id],row=scene.entities.find(r=>r.id===id);
  check(scene.revision===s.revision&&unit&&row&&key(row.position)===key(unit.position)&&
    scene.cells.some(p=>key(p)===key(row.position)));
  return row;
}
// A measured ray decides total cover independently of visual perception.
function inside(scene,center,point,radius){
  if(distance(center,point)>radius)return false;
  if(key(center)===key(point))return true;
  const line=scene.ray(center,point);
  check(typeof line?.clear==='boolean');
  return line.clear;
}
function aura(id,level,{shell=false,friendly=false}={}){
  const seconds=shell?3600:600,radius=shell?10:30;
  const target={kind:'self',range:0};
  function spec(row,grant){
    check(row.id===id&&row.level===level&&equal(row.casting,[[1,'action']])&&
      equal(row.range,['radius','feet',radius])&&row.tags.includes('concentration')&&
      equal(row.components,shell?['V','S']:['V'])&&!row.consumes&&!row.costCp&&
      equal(row.duration,[shell?['timed','hour',1]:['timed','minute',10]]));
    if(grant)check(grant.id===id&&Number.isSafeInteger(grant.rank)&&grant.rank>=level&&grant.rank<=7);
    return {local:true,component:{verbal:true,somatic:shell},target:{...target},focus:true,seconds,radius};
  }
  function inspect(s,q,scene){
    check(q.id===id&&q.actor===s.turn.active&&Number.isSafeInteger(s.clock)&&s.clock>=0&&
      Number.isSafeInteger(s.clock+seconds)&&!['decision','condition','point'].some(k=>Object.hasOwn(q,k)));
    const bound=World.bind(scene,q.actor,target,q.targets);
    // Local continuations bind explicit choices only. The self origin comes
    // from the verified caster, never from a caller-selected subject.
    const origin=measured(s,scene,q.actor).position;
    bound.result={ids:[],origin:{...origin},start:s.clock,stamp:s.sceneStamp??null};
    return bound;
  }
  function bind(s,q,scene,components,grant,debit){
    check(q.revision===s.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    return inspect(s,q,scene);
  }
  function finish(before,after,scene,result){
    const cast=completed(before,after);
    check(cast?.id===id&&!after.last.local&&equal(inspect(before,after.last.choice,scene).result,result)&&
      after.clock===before.clock&&equal(before.units,after.units));
    const {actor,rank,instance}=cast;
    check(!after.effects.some(e=>e.caster===actor&&e.concentration&&inTime(after,e)));
    const link={spell:id,caster:actor,target:actor,rank,instance,concentration:true,start:after.clock,until:after.clock+seconds};
    return {...after,effects:[...after.effects,link],last:{...after.last,local:{id,instance}}};
  }
  function sources(s){
    return s.effects.filter(e=>e.spell===id&&e.target===e.caster&&e.concentration===true&&
      !e.suppressed&&inTime(s,e)&&!traits(s,e.caster).incapacitated);
  }
  function covers(s,scene,recipient){
    const target=s.units[recipient];
    check(target);
    if(target.kind==='object'||target.dead)return false;
    return sources(s).some(({caster})=>{
      if(s.units[caster].place!==target.place)return false;
      const unit=measured(s,scene,recipient);
      if(unit.kind!=='creature')return false;
      const from=measured(s,scene,caster);
      check(from.kind==='creature'&&from.team==='ally');
      if(recipient===caster)return true;
      if(!shell&&unit.team!=='ally'&&(friendly||unit.team!=='neutral'))return false;
      return inside(scene,from.position,unit.position,radius);
    });
  }
  return {id,level,kind:'local-effect',spec,bind,finish,radius,sources,covers};
}
const rule=aura('aura-of-life',4);
function resist(s,scene,target){return rule.covers(s,scene,target)?['necrotic']:[]}
function prevents(s,scene,target,kind){
  return kind==='maximum-hp-loss'&&rule.covers(s,scene,target);
}
// Apply inside the host's one turn-start transaction. A walk, entry or
// second start for the same turn cannot provide another hit point.
function turnStart(before,after,scene){
  const target=after.turn.active,unit=after.units[target];
  check(Number.isSafeInteger(before.turnNo)&&after.turnNo===before.turnNo+1&&
    after.revision===before.revision+1&&unit&&after.lifeTurn!==after.turnNo);
  if(unit.hp!==0||unit.dead||!rule.covers(after,scene,target))return after;
  if(['undead','construct'].includes(unit.type))return after;
  check(typeof unit.living==='boolean');
  if(!unit.living)return after;
  const out=structuredClone(after);
  healTarget(out,target,1);
  out.lifeTurn=after.turnNo;
  return out;
}
module.exports=Object.freeze({...rule,resist,prevents,turnStart,aura,inside,measured});
