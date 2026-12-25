'use strict';
// Single-target 2014 protections. Range and consent are cast-time facts.
// The shared transaction owns the slot, materials, interrupt and replacement.
const {isDeepStrictEqual:equal}=require('node:util');
const World=require('../../spell-world/targets.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const target=Object.freeze({kind:'creature',range:5,sight:false,max:1});
const check=ok=>{if(!ok)throw Error('Unavailable touch effect.')};
function touch({id,level,seconds=3600,focus=true,willing=true,material,select,condition}){
  function spec(row){
    const duration=seconds===60?['timed','minute',1]:['timed','hour',1];
    check(row.id===id&&row.level===level&&equal(row.casting,[[1,'action']])&&
      equal(row.range,['point','touch',null])&&equal(row.duration,[duration])&&
      row.tags.includes('concentration')===focus&&row.components.join('')===(material?'VSM':'VS')&&
      (row.costCp??0)===(material?.minCopper??0)&&(row.consumes??false)===(material?.consume??false));
    const component={verbal:true,somatic:true};
    if(material)component.material={...material};
    return {local:true,target,component,focus,seconds};
  }
  function inspect(s,q,scene){
    check(q.id===id&&q.actor===s.turn.active&&
      Number.isSafeInteger(q.rank)&&q.rank>=level&&q.rank<=7&&
      Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+seconds)&&
      !Object.hasOwn(q,'condition')&&!Object.hasOwn(q,'point')&&Object.hasOwn(q,'decision')===!!select);
    const frame=World.bind(scene,q.actor,target,q.targets);
    const recipient=frame.result.ids[0],u=s.units[recipient];
    check(u&&!u.dead&&u.kind!=='object'&&(!willing||u.willing===true));
    const choice=select?select(s,recipient,q.decision):{};
    return {...frame,result:{...frame.result,choice,start:s.clock}};
  }
  function bind(s,q,scene,components,grant,debit){
    check(q.revision===s.revision&&grant.id===id&&grant.rank===q.rank&&debit.pool===grant.pool);
    return inspect(s,q,scene);
  }
  function finish(before,after,scene,result){
    const c=completed(before,after);
    if(!c)return after;
    check(c.id===id&&!after.last.local&&equal(c.targets,result.ids)&&c.targets.length===1&&
      before.clock===result.start&&after.clock===result.start&&equal(before.units,after.units));
    const recipient=c.targets[0],q=after.last.choice;
    check(equal(result,inspect(before,q,scene).result));
    const link={spell:id,caster:c.actor,rank:c.rank,target:recipient,instance:c.instance,
      concentration:focus,start:after.clock,until:after.clock+seconds,...result.choice};
    if(condition)Object.assign(link,{condition,conditionId:id+'-'+link.instance+'-'+recipient});
    check(!after.effects.some(e=>e.caster===c.actor&&focus&&e.concentration&&inTime(after,e)));
    return {...after,effects:[...after.effects,link],last:{...after.last,local:{id,instance:c.instance}}};
  }
  function active(s,recipient){
    return (s.effects??[]).some(e=>e.spell===id&&e.target===recipient&&!e.suppressed&&inTime(s,e));
  }
  return {kind:'local-effect',id,level,spec,bind,finish,active};
}
module.exports={touch};
