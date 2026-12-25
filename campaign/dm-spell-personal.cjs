'use strict';
// Origin-locked, timed personal effects. Never put the selected permission
// or private destination in visible events. Recheck the grant on completion.
const {isDeepStrictEqual:equal}=require('node:util');
const {named,check,Conditions}=require('./dm-spell-instant.cjs');
const {completed}=require('./spell-engine/completion.cjs');
function personal({id,level,kind,time,seconds,components,material,measure,apply}){
  function spec(row){
    check(row.id===id&&row.level===level&&equal(row.range,['point','self',null])&&
      row.components.join('')===components&&equal(row.casting,[[1,kind]])&&row.tags.includes('concentration')&&
      equal(row.duration,[['timed',time,1]])&&!!material===components.includes('M')&&!row.costCp&&!row.consumes);
    const component={verbal:components.includes('V'),somatic:components.includes('S')};
    if(material)component.material={id:material};
    return {local:true,focus:true,seconds,target:{kind:'self',range:0},component};
  }
  function inspect(s,q,scene){
    check(q.id===id&&!q.targets.length&&!Object.hasOwn(q,'condition')&&Number.isSafeInteger(q.rank)&&
      q.rank>=level&&q.rank<=7&&Number.isSafeInteger(s.clock)&&Number.isSafeInteger(s.clock+seconds));
    const proof=named(s,q);
    return {ids:[],proof:structuredClone(proof),data:measure(s,q.actor,scene,proof),start:s.clock};
  }
  function bind(s,q,scene,components,grant,debit){
    check(q.revision===s.revision&&q.rank===grant.rank&&grant.id===id&&grant.pool===debit.pool);
    return {result:inspect(s,q,scene)};
  }
  function finish(before,after,scene,result){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&equal(result,inspect(before,after.last.choice,scene))&&
      !after.effects.some(e=>e.caster===c.actor&&e.concentration&&Conditions.inTime(after,e)));
    const s=structuredClone(after);
    const row={spell:id,caster:c.actor,target:c.actor,instance:c.instance,rank:c.rank,
      concentration:true,start:s.clock,until:s.clock+seconds};
    apply(s,row,result.data);
    s.effects.push(row);
    s.last.local={id,instance:c.instance};
    return s;
  }
  return {id,level,kind:'local-effect',spec,bind,finish};
}
module.exports={personal};
