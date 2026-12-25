'use strict';
// PHB 2014 p. 231. Shared C2 continuation for approved local actions.
// Only the decision reader charges, tracks a response or replaces focus.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,creature,series,World,Conditions}=require('../../dm-spell-instant.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const Saves=require('../../spell-engine/saves.cjs');
function action({id,level,components,range,duration=['instant',null,null],seconds=0,
  focus=false,target,material,heldOnly=false,substitutable=false,measure,apply}){
  function spec(row){
    check(row.id===id&&row.level===level&&equal(row.casting,[[1,'action']])&&
      equal(row.range,range)&&equal(row.duration,[duration])&&row.components.join('')===components&&
      row.tags.includes('concentration')===focus&&!row.consumes&&
      (row.costCp??0)===(material?.minCopper??0)&&components.includes('M')===!!material);
    const component={verbal:components.includes('V'),somatic:components.includes('S')};
    if(material)component.material={...material};
    return {local:true,component,target:{...target},seconds,focus};
  }
  function inspect(s,q,scene,attack,dc){
    check(q.id===id&&q.actor===s.turn.active&&Number.isSafeInteger(q.rank)&&q.rank>=level&&q.rank<=7&&
      !Object.hasOwn(q,'point')&&!Object.hasOwn(q,'condition')&&
      Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+seconds));
    const detail=measure(s,q,scene,target,dc);
    return structuredClone({ids:q.targets,actor:q.actor,rank:q.rank,detail,attack,dc,
      stamp:s.sceneStamp??null,start:s.clock});
  }
  function bind(s,q,scene,components,grant,debit){
    check(s.revision===q.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool&&
      Number.isSafeInteger(grant.dc)&&Number.isSafeInteger(grant.attack));
    if(material&&substitutable&&!heldOnly&&material.minCopper===0&&!material.consume){
      check(['item','focus','pouch'].includes(components.method));
    }else if(material){
      const item=s.casters[q.actor].components.items.find(i=>i.id===components.itemId);
      check(components.method==='item'&&item?.owner===q.actor&&item.type===material.id&&
        item.copper>=material.minCopper&&item.quantity>0&&(!heldOnly||item.held===true));
    }
    return {result:inspect(s,q,scene,grant.attack,grant.dc)};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&before.clock===after.clock&&
      equal(result,inspect(before,after.last.choice,scene,result.attack,result.dc))&&
      (!focus||!after.effects.some(e=>e.caster===c.actor&&e.concentration&&Conditions.inTime(after,e))));
    const s=structuredClone(after);
    const link={spell:id,caster:c.actor,target:c.actor,instance:c.instance,rank:c.rank,
      concentration:focus,start:s.clock,until:s.clock+seconds};
    if(seconds)s.effects.push(link);
    s.last.events=apply(s,c,result,series(s.last.rolls,draw),link,scene);
    s.last.local={id,instance:c.instance};
    return s;
  }
  return {id,level,kind:'local-effect',spec,bind,finish};
}
const id='destructive-wave';
const choices=Object.freeze(['radiant','necrotic']);
const target={kind:'creature',range:30,sight:false,max:1e6};
function formula(type,dc){
  return {dc,save:{ability:'con',half:true},
    damage:['thunder',type].map(type=>({type,count:5,sides:6}))};
}
function measure(s,q,scene,target,dc){
  check(choices.includes(q.decision));
  const frame=World.bind(scene,q.actor,target,q.targets);
  for(const key of frame.result.ids)creature(s,key,'con');
  const effect=formula(q.decision,dc);
  Saves.validate(s,q,effect,frame.result);
  const auras=Saves.hasAuras(s)?Saves.measure(s,effect,frame.result,scene):null;
  return {positions:frame.positions,selection:frame.result,type:q.decision,auras};
}
function apply(s,c,result,draw,link,scene){
  const {selection,type}=result.detail;
  // Resolve against the pre-commit measurement. This local continuation
  // has already advanced the outer revision, unlike an ordinary save.
  const stage={...s,revision:s.revision-1};
  const events=Saves.apply(stage,s.last.choice,formula(type,result.dc),selection,draw,scene);
  Object.assign(s,stage,{revision:c.instance});
  for(const event of events){
    const key=event.id,unit=s.units[key];
    if(event.save.passes||unit.dead||Conditions.immunities(s,key).has('prone')||
      Conditions.list(s,key).some(x=>x.kind==='prone'))continue;
    (unit.conditions??=[]).push({id:id+'-'+c.instance+'-'+key,kind:'prone'});
    event.prone=true;
  }
  return events;
}
module.exports=Object.freeze({...action({id,level:5,components:'V',range:['radius','feet',30],
  target,measure,apply}),choices,action});
