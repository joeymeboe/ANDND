'use strict';
// Scoped paid concentration continuations for the third-level weapon and
// self spells. Follow-up actions use the persisted source, never a new slot.
const {isDeepStrictEqual:equal}=require('node:util');
const {completed}=require('../../spell-engine/completion.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {bind:measure}=require('../../spell-world/targets.cjs');
const {choice,check}=require('../../spell-rulings/host.cjs');
function linked({id,bonus=false,touch=false,aura=false,minutes=1,components='VS',select,save,attach}){
  const seconds=minutes*60,level=3;
  const target=touch?{kind:'object',range:5,sight:false,max:1}:{kind:'self',range:0};
  function spec(row){
    check(row.id===id&&row.level===level&&equal(row.casting,[[1,bonus?'bonus':'action']])&&
      equal(row.range,aura?['radius','feet',30]:['point',touch?'touch':'self',null])&&
      equal(row.duration,[minutes===60?['timed','hour',1]:['timed','minute',minutes]])&&
      row.tags.includes('concentration')&&row.components.join('')===components&&
      !row.consumes&&!row.costCp&&(!save||equal(row.saves,[save])));
    const component={verbal:true,somatic:components.includes('S')};
    if(components.includes('M'))component.material={id:'meteor-mixture'};
    return {local:true,target:{...target},component,seconds,focus:true};
  }
  function inspect(s,q,scene,dc){
    check(q.id===id&&q.actor===s.turn.active&&Number.isSafeInteger(q.rank)&&q.rank>=3&&q.rank<=7&&
      !Object.hasOwn(q,'point')&&!Object.hasOwn(q,'condition')&&Object.hasOwn(q,'decision')===!!select&&
      (!save||Number.isSafeInteger(dc)&&dc>0)&&Number.isSafeInteger(s.clock+seconds));
    const frame=measure(scene,q.actor,target,q.targets);
    const recipient=touch?frame.result.ids[0]:q.actor;
    const details=select?select(s,q,recipient,scene):{};
    frame.result={ids:[...q.targets],recipient,positions:frame.positions,stamp:s.sceneStamp??null,
      start:s.clock,dc:save?dc:null,details};
    return frame;
  }
  function bind(s,q,scene,components,grant,debit){
    check(s.revision===q.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    return inspect(s,q,scene,grant.dc);
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&before.clock===after.clock&&
      equal(result,inspect(before,after.last.choice,scene,result.dc).result)&&
      !after.effects.some(e=>e.caster===c.actor&&e.concentration&&inTime(after,e)));
    const next=structuredClone(after);
    const e={spell:id,caster:c.actor,target:result.recipient,instance:c.instance,rank:c.rank,
      concentration:true,start:after.clock,until:after.clock+seconds,...(save?{dc:result.dc}:{})};
    next.effects.push(e);next.last.local={id,instance:e.instance};
    if(attach)attach(next,e,result.details,draw);
    return next;
  }
  function active(s,caster){
    return s.effects.findLast(e=>e.spell===id&&e.caster===caster&&e.concentration&&!e.suppressed&&inTime(s,e));
  }
  return {id,level,kind:'local-effect',spec,bind,finish,active};
}
function objectOffer(s,q,target,type){
  const pick=choice(s.weaponOffers?.[q.actor],q.decision),u=s.units[target];
  check(s.sceneStamp&&pick.stamp===s.sceneStamp&&pick.revision===q.revision&&pick.actor===q.actor&&
    pick.reviewed===true&&pick[type]===target&&u.kind==='object'&&u.type===type&&
    u.destroyed===false&&u.instance&&u.instance===pick.instance);
  return {pick,u};
}
module.exports={linked,objectOffer};
