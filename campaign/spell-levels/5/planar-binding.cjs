'use strict';
// PHB p. 265. Independent creatures only. A target already under a
// summoning spell requires a separate duration and concentration ruling.
const {ceremony,check,valid,subject,step,orders,clean,n,caster,key,Saves,Conditions}=require('../../dm-spell-called.cjs');
const id='planar-binding',level=5;
function inspect(s,q,o,scene,frame){
  const [target]=q.targets,u=subject(s,target);
  check((s.context==='field'||(['room','board'].includes(s.context)&&s.encounter?.mode===s.context&&s.encounter.castingRounds===id&&q.provider==='class'&&require('../../spell-world/pending.cjs').minuteAllowed(id,q.mode,q.rank,s.context)))&&q.mode==='slot'&&s.revision===scene.revision&&
    o.target===target&&valid(u.identity)&&u.identity===o.identity&&target!==q.actor&&!Object.hasOwn(s.casters,target)&&
    key(frame.positions[1])===key(u.position)&&key(frame.positions[0])===key(s.units[q.actor].position)&&
    u.place===o.place&&u.hp>0&&!u.dead&&!u.owner&&!u.called&&!u.summon&&!u.origin&&
    ['celestial','elemental','fey','fiend'].includes(u.type)&&n(u.saves?.cha)&&
    o.independent===true&&o.defensesReviewed===true&&!Saves.hasAuras(s)&&
    !s.effects.some(t=>t.target===target&&t.spell===id)&&n(o.started)&&
    n(o.started+3600+30*86400)&&o.started>=0);
  if(s.pending){
    const trace=s.bindingTrace;
    check(s.pending.choice.id===id&&s.pending.local.startedAt===o.started&&
      s.clock+s.pending.remaining===o.started+3600&&trace?.stamp===s.sceneStamp&&
      trace.actor===q.actor&&trace.target===target&&trace.identity===u.identity&&trace.revision===s.revision&&
      trace.start===o.started&&trace.end===o.started+3600&&trace.verified===true&&
      trace.continuousRange===true);
  }else check(!s.bindingTrace&&(s.clock===o.started||s.context!=='field'&&s.clock>o.started&&s.clock<o.started+3600));
  return {target,dc:caster(s,q).dc};
}
function apply(s,c,{target,dc},draw){
  const save=Saves.save(s,target,'cha',dc,0,draw);
  s.last.events=[{id:target,save}];
  delete s.bindingTrace;
  if(save.passes)return;
  const until=s.clock+[1,10,30][c.rank-5]*86400;
  const row={spell:id,caster:c.actor,instance:c.instance,rank:c.rank,start:s.clock,until};
  s.effects.push({...row,target,concentration:false});
  (s.calls??=[]).push({...row,members:[target],returnPoint:{place:s.units[target].place,
    position:structuredClone(s.units[target].position)}});
  s.units[target].called=c.instance;
}
function command(s,e){
  const {out,g}=step(s,e,id);
  orders(s,e,g);
  check(Conditions.traits(s,e.actor).canSpeak&&e.understood===true&&typeof e.hostile==='boolean');
  delete g.returnTo;g.instruction={order:e.order,literal:e.hostile};
  return out;
}
function complete(s,e){
  const {out,g}=step(s,e,id);
  check(g.instruction&&e.order===g.instruction.order&&valid(e.order)&&
    e.taskComplete===true&&typeof e.samePlane==='boolean');
  g.returnTo=e.samePlane?e.actor:g.returnPoint;delete g.instruction;return out;
}
function finishGroup(s,e){
  const {out,g,link}=step(s,e,id,false);
  check(e.cause==='expiry'&&s.clock>=g.until||e.cause==='dispelled'&&e.dispelVerified===true&&!link);
  delete out.units[g.members[0]].called;clean(out,g);
  return out;
}
module.exports=Object.freeze({...ceremony({id,level,casting:[1,'hour'],range:['point','feet',60],
  target:{kind:'creature',range:60,sight:false},material:'jewel',copper:100000,consume:true,
  duration:['timed','hour',24],inspect,apply}),command,complete,finishGroup});
