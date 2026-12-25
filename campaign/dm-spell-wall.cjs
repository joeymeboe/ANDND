'use strict';
// The client submits one token. Only the host supplies a surveyed plane,
// affected units and verified contact decisions for this revision.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {completed}=require('./spell-engine/completion.cjs');
const {named,series}=require('./dm-spell-instant.cjs');
const {check,integer,frame,unit,World,Conditions}=require('./dm-spell-containment.cjs');
function wall({id,material,measure,apply}){
  function spec(row){
    check(row.id===id&&row.level===5&&equal(row.casting,[[1,'action']])&&
      row.tags.includes('concentration')&&equal(row.range,['point','feet',120])&&
      equal(row.duration,[['timed','minute',10]])&&row.components.join('')==='VSM'&&
      !row.costCp&&!row.consumes);
    return {local:true,target:{kind:'local'},component:{verbal:true,somatic:true,material:{id:material}},
      seconds:600,focus:true};
  }
  function inspect(s,q,scene,dc,attack){
    const a=named(s,q),{place,origin}=a;
    check(q.actor===s.turn.active&&q.id===id&&!q.ready&&integer(q.rank)&&q.rank>=5&&q.rank<=7&&
      integer(dc)&&dc>0&&integer(attack)&&integer(s.clock)&&s.clock>=0&&integer(s.clock+600)&&
      integer(s.turnNo)&&s.turnNo>=0&&equal(q.targets,[])&&!Object.hasOwn(q,'condition')&&
      !Object.hasOwn(q,'point')&&a.contactFree===true&&a.surveyed===true);
    const map=frame(s,scene,place);
    unit(s,scene,place,q.actor);
    World.bind(scene,q.actor,{kind:'point',range:120,sight:false},[],origin);
    const data=measure(s,q,scene,a,map,dc);
    const seal=createHash('sha256').update(JSON.stringify([a,s.units,s.walls,s.places[place]])).digest('hex');
    return structuredClone({ids:[],dc,attack,place,seal,start:s.clock,turn:s.turnNo,data});
  }
  function bind(s,q,scene,components,grant,debit){
    check(s.revision===q.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    return {result:inspect(s,q,scene,grant.dc,grant.attack)};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&equal(before.units,after.units)&&before.clock===after.clock&&
      equal(result,inspect(before,after.last.choice,scene,result.dc,result.attack))&&
      !after.effects.some(t=>t.caster===c.actor&&t.concentration&&Conditions.inTime(after,t)));
    const s=structuredClone({...after,revision:before.revision});
    const link={spell:id,instance:c.instance,rank:c.rank,caster:c.actor,target:c.actor,
      concentration:true,anchor:true,start:s.clock,until:s.clock+600,place:result.place,
      dc:result.dc,attack:result.attack};
    s.effects.push(link);
    s.last.events=apply(s,scene,link,structuredClone(result.data),series(s.last.rolls,draw));
    s.last.local={id,instance:c.instance};
    s.revision=after.revision;
    return s;
  }
  return {id,level:5,kind:'local-effect',spec,bind,finish};
}
module.exports={wall};
