'use strict';
// Trusted instant local continuations. No payment or target enumeration here.
// Only approved opaque choices and explicit subjects enter the outer choice.
// The sealed measurement stays private across interrupts and restoration.
const {isDeepStrictEqual:equal}=require('node:util');
const {completed}=require('./spell-engine/completion.cjs');
const Conditions=require('./spell-engine/conditions.cjs');
const {dice}=require('./spell-engine/rolls.cjs');
const {check,subject,stamp}=require('./spell-rulings/host.cjs');
const World=require('./spell-world/targets.cjs');
function creature(s,k,ability){
  const u=subject(s,k);
  check(!u.dead&&u.kind!=='object'&&Number.isSafeInteger(u.hp)&&Number.isSafeInteger(u.maxHp));
  if(ability)check(Number.isSafeInteger(u.saves?.[ability]));
  return u;
}
function named(s,q){
  const t=s.localChoice;
  check(stamp(s.sceneStamp)&&t?.stamp===s.sceneStamp&&stamp(t.token)&&t.token===q.decision&&
    t.reviewed===true&&t.actor===q.actor&&t.spell===q.id&&t.revision===q.revision&&t.rank===q.rank);
  return t;
}
function series(rolls,draw){
  return sides=>{
    const value=draw(sides,rolls.length);
    check(Number.isSafeInteger(value)&&value>=1&&value<=sides);
    rolls.push({sides,value});return value;
  };
}
function hit(s,event,part,draw,auraScene){
  if(!event.negated)
    require('./spell-engine/attacks.cjs').damage(s,event,part,{savedHalf:event.save.passes,auraScene},draw);
}
function save(s,id,ability,dc,draw,scene,half=true){
  const saves=require('./spell-engine/saves.cjs');
  if(!saves.hasAuras(s))return {save:saves.save(s,id,ability,dc,0,draw)};
  const outcome=require('./spell-levels/5/circle-of-power.cjs').save(s,scene,id,
    {key:ability,dc,cover:0,magical:true,half,causes:[]},draw);
  return outcome.negated?outcome:{save:outcome.save};
}
function instant({id,level,target,components,material,measure,apply,subjects,type}){
  const range=['point','feet',target.range];
  function spec(row){
    check(row.id===id&&row.level===level&&equal(row.range,range)&&equal(row.casting,[[1,'action']])&&
      equal(row.duration,[['instant',null,null]])&&row.components.join('')===components&&
      !row.tags.includes('concentration')&&!row.costCp&&!row.consumes&&components.includes('M')===!!material);
    const component={verbal:components.includes('V'),somatic:components.includes('S')};
    if(material)component.material={id:material};
    return {local:true,target,component,focus:false,seconds:0};
  }
  function inspect(s,q,scene,dc){
    check(q.id===id&&Number.isInteger(q.rank)&&q.rank>=level&&q.rank<=7&&
      !Object.hasOwn(q,'condition')&&Number.isSafeInteger(dc)&&dc>0&&Number.isSafeInteger(s.clock));
    const value=measure(s,q,scene,target);
    const result={ids:q.targets.slice(),dc,detail:structuredClone(value),stamp:s.sceneStamp??null,clock:s.clock};
    const saves=require('./spell-engine/saves.cjs');
    if(saves.hasAuras(s))result.auras=saves.measure(s,{damage:{type},save:{half:true}},
      {ids:subjects(value)},scene);
    return result;
  }
  function bind(s,q,scene,components,grant,debit){
    check(q.revision===s.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    return {result:inspect(s,q,scene,grant.dc)};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&equal(result,inspect(before,after.last.choice,scene,result.dc)));
    check(equal(before.units,after.units));
    // This frame measured the start of this transaction. Keep that revision
    // for defenses and restore the writer's one paid revision afterward.
    const s=structuredClone({...after,revision:before.revision});
    s.last.events=apply(s,c,result.detail,result.dc,series(s.last.rolls,draw),scene);
    s.revision=after.revision;
    s.last.local={id,instance:c.instance};
    return s;
  }
  return {id,level,kind:'local-effect',spec,bind,finish};
}
module.exports={instant,creature,named,series,hit,save,dice,check,World,Conditions};
