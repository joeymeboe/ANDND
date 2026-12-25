'use strict';
// PHB 2014 p. 230. Treat dim light as bright and ordinary darkness as
// dim, without color. This never establishes a clear ray or a known target.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,subject,stamp}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const World=require('../../spell-world/targets.cjs');
const level=2;
// The three nonconcentration grants share a single paid continuation.
// Keep the measured recipient private for a spell cast on oneself.
function timed({id,hours=1,touch=false,material,select}){
  const seconds=hours*3600,target=Object.freeze(touch?
    {kind:'creature',range:5,sight:false}:{kind:'self',range:0});
  function spec(row){
    check(row.id===id&&row.level===level&&row.components.join('')==='VSM'&&!row.consumes&&
      row.costCp===material.minCopper&&equal(row.casting,[[1,'action']])&&
      equal(row.range,['point',touch?'touch':'self',null])&&
      equal(row.duration,[['timed','hour',hours]])&&!row.tags.includes('concentration'));
    return {local:true,target,focus:false,seconds,component:{verbal:true,somatic:true,material:{...material}}};
  }
  function inspect(s,q,scene){
    check(q.id===id&&s.turn.active===q.actor&&Number.isSafeInteger(q.rank)&&q.rank>=level&&q.rank<=7&&
      Object.hasOwn(q,'decision')===!!select&&['point','condition','ready'].every(k=>!Object.hasOwn(q,k))&&
      Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+seconds)&&
      stamp(s.sceneStamp)&&s.revision===scene.revision);
    const frame=World.bind(scene,q.actor,target,q.targets),recipient=frame.result.ids[0];
    const u=subject(s,recipient),actor=subject(s,q.actor);
    check(!u.dead&&u.kind!=='object'&&u.place===actor.place&&scene.id===actor.place&&
      key(actor.position)===key(frame.positions[0])&&key(u.position)===key(frame.positions[1])&&
      (!touch||u.willing===true));
    return {ids:[...q.targets],recipient,positions:frame.positions,stamp:s.sceneStamp,place:u.place,
      start:s.clock,details:select?select(s,recipient,q.decision):{}};
  }
  function bind(s,q,scene,components,grant,debit){
    check(q.revision===s.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    return {result:inspect(s,q,scene)};
  }
  function finish(before,after,scene,result){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&before.sceneStamp===after.sceneStamp&&before.clock===after.clock&&
      equal(before.units,after.units)&&equal(result,inspect(before,after.last.choice,scene)));
    const link={spell:id,caster:c.actor,target:result.recipient,instance:c.instance,rank:c.rank,
      concentration:false,start:after.clock,until:after.clock+seconds,...result.details};
    return {...after,effects:[...after.effects,link],last:{...after.last,local:{id,instance:c.instance}}};
  }
  const active=(s,k)=>Conditions.active(s,k,id);
  return {id,level,kind:'local-effect',spec,bind,finish,active};
}
const rule=timed({id:'darkvision',hours:8,touch:true,material:{id:'dried-carrot-or-agate'}});
function range(s,k){
  const u=subject(s,k),innate=u.senses?.darkvision??u.darkvision??0;
  check(Number.isSafeInteger(innate)&&innate>=0);
  const guardian=Conditions.active(s,k,'guardian-of-nature')?
    require('../4/guardian-of-nature.cjs').traits(s,k).darkvision:0;
  return Math.max(innate,guardian,rule.active(s,k)?60:0);
}
function visible(s,k,f){
  return f.audience===k&&f.revision===s.revision&&stamp(f.stamp)&&f.stamp===s.sceneStamp&&
    f.permitted===true&&f.clear===true&&f.seeable===true&&Number.isFinite(f.feet)&&f.feet>=0&&
    !subject(s,k).dead&&!Conditions.traits(s,k).blinded;
}
function sight(s,k,f){
  if(!visible(s,k,f)||f.magicalDarkness!==false)return null;
  const feet=range(s,k);
  if(!feet||f.feet>feet)return null;
  if(f.light==='dim')return {light:'bright',monochrome:false};
  if(f.light==='dark')return {light:'dim',monochrome:true};
  return null;
}
module.exports=Object.freeze({...rule,range,sight,timed,visible});
