'use strict';
// Trusted, paid bonus-action concentration effects. Follow-up rolls belong
// to their host event. No action, slot or dice are spent on inspection.
const {isDeepStrictEqual:equal}=require('node:util');
const {completed}=require('../../spell-engine/completion.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const World=require('../../spell-world/targets.cjs');
const Roll=require('../../spell-engine/rolls.cjs');
const check=ok=>{if(!ok)throw Error('Unavailable bonus spell.')};
function bonus({id,level,type,save,object=false,select,attach}){
  const seconds=object?3600:60;
  const target=Object.freeze(object?{kind:'object',range:5,sight:false,max:1}:{kind:'self',range:0});
  function spec(row){
    check(row.id===id&&row.level===level&&equal(row.casting,[[1,'bonus']])&&
      equal(row.range,['point',object?'touch':'self',null])&&row.components.join('')===(object?'VS':'V')&&
      equal(row.duration,[['timed',object?'hour':'minute',1]])&&row.tags.includes('concentration')&&
      !row.costCp&&!row.consumes&&equal(row.damageTypes,[type])&&equal(row.saves,save?[save]:undefined));
    return {local:true,target,focus:true,seconds,component:{verbal:true,somatic:object}};
  }
  function inspect(s,q,scene,dc){
    check(q.id===id&&q.actor===s.turn.active&&Number.isSafeInteger(q.rank)&&q.rank>=level&&q.rank<=7&&
      !Object.hasOwn(q,'condition')&&!Object.hasOwn(q,'point')&&Object.hasOwn(q,'decision')===!!select&&
      Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+seconds)&&
      (!save||Number.isSafeInteger(dc)&&dc>0));
    const frame=World.bind(scene,q.actor,target,q.targets);
    const recipient=frame.result.ids[0];
    const details=select?select(s,q,recipient):{};
    // A self spell has no player-selected target. The private recipient is
    // still measured and sealed along with its position and clock.
    const result={ids:[...q.targets],recipient,positions:frame.positions,stamp:s.sceneStamp??null,
      start:s.clock,details,dc:save?dc:null};
    return {...frame,result};
  }
  function bind(s,q,scene,components,grant,debit){
    check(s.revision===q.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    return inspect(s,q,scene,grant.dc);
  }
  function finish(before,after,scene,result){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&after.clock===before.clock&&
      equal(result,inspect(before,after.last.choice,scene,result.dc).result)&&
      !after.effects.some(e=>e.caster===c.actor&&e.concentration&&Conditions.inTime(after,e)));
    const link={spell:id,caster:c.actor,rank:c.rank,target:result.recipient,instance:c.instance,
      start:after.clock,until:after.clock+seconds,concentration:true,...(save?{dc:result.dc}:{})};
    const out=structuredClone(after);
    if(attach)attach(out,link,result.details);
    out.effects.push(link);
    out.last.local={id,instance:c.instance};
    return out;
  }
  function active(s,caster){
    return s.effects.findLast(e=>e.spell===id&&e.caster===caster&&e.concentration&&
      !e.suppressed&&Conditions.inTime(s,e));
  }
  return {id,level,kind:'local-effect',spec,bind,finish,active};
}
// One staged continuation of an already authorized attack. The ordinary
// damage parts already include their critical dice. Group them with this
// rider before defense, temporary HP and the target's one focus check.
function smite({id,level,type,save,count,sides,melee,prepare,resolve}){
  const rule=bonus({id,level,type,save});
  function eligible(s,event){
    const u=s.units[event.target],link=rule.active(s,event.actor);
    return !!(link&&!link.triggered&&u&&u.kind!=='object'&&!u.dead&&event.actor!==event.target&&
      event.weaponAttack===true&&event.hit===true&&(!melee||event.melee===true));
  }
  function strike(s,event,draw){
    const {actor,target,instance,revision,parts,critical,magical}=event;
    check(revision===s.revision&&event.stamp===s.sceneStamp&&s.sceneStamp&&
      !s.interrupt&&!s.review&&!s.pending&&eligible(s,event)&&event.verified===true&&
      rule.active(s,actor).instance===instance&&typeof critical==='boolean'&&typeof magical==='boolean'&&
      Array.isArray(parts)&&parts.length&&parts.every(p=>typeof p.type==='string'&&p.type&&Number.isSafeInteger(p.sum)));
    const next=structuredClone(s),source=rule.active(next,actor),before=s.units[target];
    if(prepare)prepare(next,target,source);
    const {rolls,die}=ledger(draw);
    const extra={type,...Roll.dice(die,sides,count,0,critical)};
    const hit={id:target};
    source.triggered=true;
    require('../../spell-engine/attacks.cjs').damage(next,hit,[...structuredClone(parts),extra],{crit:critical,magical},die);
    const result=resolve(next,source,target,before,die);
    next.lastSmite={actor,instance,spell:id,hit,result,rolls};
    next.revision++;
    return next;
  }
  return {...rule,eligible,strike};
}
function ledger(draw){
  const rolls=[];
  const die=sides=>{
    const value=draw(sides,rolls.length);
    check(Number.isInteger(value)&&value>=1&&value<=sides);
    rolls.push({sides,value});return value;
  };
  return {rolls,die};
}
module.exports={bonus,smite,ledger};
