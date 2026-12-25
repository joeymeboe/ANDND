'use strict';
// Acquisitions Incorporated p. 77. Hearing is an explicit host observation,
// independent of visibility. Each listener owns a separate temporary HP pool.
const {isDeepStrictEqual:equal}=require('node:util');
const {completed}=require('../../spell-engine/completion.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const World=require('../../spell-world/targets.cjs');
const id='motivational-speech',level=3,seconds=3600;
const target=Object.freeze({kind:'creature',range:60,sight:false,max:5});
const check=ok=>{if(!ok)throw Error('Unavailable Motivational Speech.')};
function points(rank){
  check(Number.isSafeInteger(rank)&&rank>=level&&rank<=7);
  return 5*(rank-2);
}
function spec(row,grant){
  check(row.id===id&&row.level===level&&equal(row.casting,[[1,'minute']])&&
    equal(row.duration,[['timed','hour',1]])&&equal(row.range,['point','feet',60])&&
    equal(row.components,['V'])&&!row.consumes&&!row.costCp&&!row.tags.includes('concentration'));
  return {local:true,component:{verbal:true,somatic:false},focus:false,seconds,target,temp:points(grant?.rank??level)};
}
function inspect(s,q,scene){
  check(q.id===id&&q.actor===s.turn.active&&(s.context==='field'||
    s.encounter?.castingRounds===id&&s.encounter.mode===s.context&&['board','room'].includes(s.context))&&
    !['point','condition','decision'].some(k=>Object.hasOwn(q,k))&&
    Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+seconds));
  const frame=World.bind(scene,q.actor,target,q.targets);
  const listeners=frame.result.ids.map(key=>{
    const u=s.units[key];
    check(u&&!u.dead&&u.kind!=='object'&&s.audible?.[q.actor]?.[key]===true&&
      !Conditions.list(s,key).some(c=>c.kind==='deafened'));
    const prior=u.temp??0;
    check(Number.isSafeInteger(prior)&&prior>=0);
    check(!s.effects.some(e=>e.spell===id&&e.target===key&&e.pausedTemp!==undefined));
    // Never replace a conflicting pool by size. The host records the
    // recipient's choice whenever it has an existing balance.
    const choice=prior?s.speechChoice?.[key]:'take';
    check(['take','keep'].includes(choice));
    return {key,prior,choice};
  });
  Object.assign(frame.result,{listeners,start:s.clock,temp:points(q.rank)});
  return frame;
}
function bind(s,q,scene,components,grant,debit){
  check(s.revision===q.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
  return inspect(s,q,scene);
}
function finish(before,after,scene,result){
  const c=completed(before,after);
  check(c?.id===id&&before.pending&&!after.last.local&&after.clock===before.clock+before.pending.remaining&&
    equal(result,inspect(after,after.last.choice,scene).result));
  const out=structuredClone(after);
  for(const {key,choice} of result.listeners){
    if(out.speechChoice)delete out.speechChoice[key];
    if(choice==='keep')continue;
    replace(out,key);
    const unit=out.units[key];
    unit.temp=result.temp;
    unit.speechTemp=c.instance;
    out.effects.push({spell:id,caster:c.actor,target:key,instance:c.instance,rank:c.rank,
      concentration:false,start:out.clock,until:out.clock+seconds,nextAttack:false});
  }
  out.last.local={id,instance:c.instance};
  return out;
}
function active(s,target){
  const u=s.units[target];
  return u?.temp>0?s.effects.find(e=>e.spell===id&&e.target===target&&e.instance===u.speechTemp&&
    !e.suppressed&&Conditions.inTime(s,e)):undefined;
}
function advantage(s,target,key){return key==='wis'&&!!active(s,target)}
// These callbacks operate on an already staged transaction. Call replace
// BEFORE writing another source's temporary HP, even for the same amount.
function replace(s,target){
  const u=s.units[target];
  if(u.speechTemp===undefined)return;
  s.effects=s.effects.filter(e=>!(e.spell===id&&e.target===target&&e.instance===u.speechTemp));
  delete u.speechTemp;
  u.temp=0;
}
// Run after damage, clock advance, suppression changes or dispel. Suppression pauses benefits
// without treating the link as expired or creating a second balance.
function sync(s){
  for(const [target,u] of Object.entries(s.units)){
    if(u.speechTemp===undefined)continue;
    const link=s.effects.find(e=>e.spell===id&&e.target===target&&e.instance===u.speechTemp&&Conditions.inTime(s,e));
    if(!link||!u.temp&&link.pausedTemp===undefined){replace(s,target);continue}
    if(link.pausedTemp!==undefined){
      check(u.temp===0);
      if(!link.suppressed){
        u.temp=link.pausedTemp;
        delete link.pausedTemp;
      }
    }else if(link.suppressed){
      link.pausedTemp=u.temp;
      u.temp=0;
    }
  }
}
function hit(s,target){
  const e=active(s,target);
  if(e)e.nextAttack=true;
}
function attack(s,target){
  const e=active(s,target);
  if(!e?.nextAttack)return false;
  e.nextAttack=false;
  return true;
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,bind,finish,active,advantage,replace,sync,hit,attack});
