'use strict';
// XGE p. 163. Both sixth-level defenses place a single timed, concentrated
// link. Only the casting transaction can create one or replace prior focus.
const {isDeepStrictEqual:equal}=require('node:util');
const {completed}=require('../../spell-engine/completion.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const World=require('../../spell-world/targets.cjs');
const check=ok=>{if(!ok)throw Error('Unavailable spell defense.')};
function defense({id,target,range,casting,material}){
  const level=6,seconds=60;
  function spec(row){
    check(row.id===id&&row.level===level&&equal(row.casting,[[1,casting]])&&
      equal(row.range,range)&&row.components.join('')===(material?'VSM':'VS')&&
      row.tags.includes('concentration')&&equal(row.duration,[['timed','minute',1]])&&
      !row.consumes&&(row.costCp??0)===(material?.minCopper??0));
    const component={verbal:true,somatic:true};
    if(material)component.material={...material};
    return {local:true,component,focus:true,seconds,target:{...target}};
  }
  function inspect(s,q,scene){
    check(q.id===id&&q.actor===s.turn.active&&[6,7].includes(q.rank)&&
      !['condition','point','decision'].some(k=>Object.hasOwn(q,k))&&
      Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+seconds));
    const frame=World.bind(scene,q.actor,target,q.targets);
    const recipient=frame.result.ids[0],u=s.units[recipient];
    check(u&&!u.dead&&u.kind!=='object');
    // Self is an implicit subject, never a client-selected ID.
    frame.result={ids:[...q.targets],recipient,positions:frame.positions,start:s.clock,
      stamp:s.sceneStamp??null,turn:s.turnNo??null};
    return frame;
  }
  function bind(s,q,scene,components,grant,debit){
    check(s.revision===q.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    return inspect(s,q,scene);
  }
  function finish(before,after,scene,result){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&before.clock===after.clock&&
      equal(result,inspect(before,after.last.choice,scene).result)&&
      !after.effects.some(e=>e.caster===c.actor&&e.concentration&&Conditions.inTime(after,e)));
    const link={spell:id,caster:c.actor,target:result.recipient,rank:c.rank,instance:c.instance,
      start:after.clock,until:after.clock+seconds,concentration:true,castTurn:result.turn};
    return {...after,effects:[...after.effects,link],last:{...after.last,local:{id,instance:c.instance}}};
  }
  function active(s,target){
    return s.effects.findLast(e=>e.spell===id&&e.target===target&&e.concentration&&
      !e.suppressed&&Conditions.inTime(s,e));
  }
  return {id,level,kind:'local-effect',spec,bind,finish,active};
}
const rule=defense({id:'primordial-ward',target:{kind:'self',range:0},
  range:['point','self',null],casting:'action'});
const types=Object.freeze(['acid','cold','fire','lightning','thunder']);
function resist(s,target){
  const link=rule.active(s,target);
  return link&&!link.immunity?[...types]:[];
}
function immune(s,target){
  const type=rule.active(s,target)?.immunity;
  return type?[type]:[];
}
// A host scores the incoming packet with resistance first. It can offer only
// types that would actually deal damage. Spending the reaction replaces ALL
// five resistances before that same packet is scored again and applied once.
function choices(s,actor,delta){
  if(!s.turn.reactions[actor]||s.turn.prompt||!Conditions.traits(s,actor).canAct)return [];
  return resist(s,actor).filter(type=>delta.entries.some(p=>p.type===type&&p.value>0));
}
function react(s,{actor,instance,revision,turn,type,event},delta){
  const link=rule.active(s,actor);
  check(link&&link.caster===actor&&link.instance===instance&&revision===s.revision&&
    Number.isSafeInteger(turn)&&turn===s.turnNo&&Number.isSafeInteger(event)&&event>s.turn.event&&
    !s.pending&&!s.interrupt&&!s.review&&choices(s,actor,delta).includes(type));
  // Staged mutation inside the host's damage transaction. This reaction is
  // not another casting and does not alter the bonus-spell flags.
  s.turn.reactions[actor]=false;
  s.turn.event=event;
  Object.assign(link,{immunity:type,reactedOn:turn});
}
function endTurn(s,actor,turn){
  check(s.turn.active===actor&&Number.isSafeInteger(turn)&&turn===s.turnNo);
  s.effects=s.effects.filter(e=>!(e.spell===rule.id&&e.caster===actor&&e.reactedOn<turn));
}
module.exports=Object.freeze({...rule,resist,immune,choices,react,endTurn,defense});
