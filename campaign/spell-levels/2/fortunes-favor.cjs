'use strict';
// EGW p. 186. Each recipient may dismiss only their own copy. The host
// suspends an ordinary d20 before applying its consequences. This is neither
// a reaction nor a new attack, save, or ability check.
const {isDeepStrictEqual:equal}=require('node:util');
const {ceremony,check,Conditions}=require('../../dm-spell-ceremony.cjs');
const {creature,series}=require('../../dm-spell-instant.cjs');
const {stamp,sync}=require('../../spell-rulings/host.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const Roll=require('../../spell-engine/rolls.cjs');
const id='fortunes-favor',level=2,seconds=3600;
const integer=Number.isSafeInteger;
function inspect(s,q,o,scene,frame){
  const actor=creature(s,q.actor);
  check(scene.id===o.place&&scene.revision===s.revision&&equal(q.targets,o.subjects)&&
    q.targets.length<=q.rank-1&&key(actor.position)===key(frame.positions[0]));
  for(const [i,k] of q.targets.entries()){
    const u=creature(s,k);
    check(u.place===o.place&&key(u.position)===key(frame.positions[i+1]));
    if(k!==q.actor)check(u.willing===true&&!Conditions.traits(s,q.actor).blinded&&
      scene.ray(actor.position,u.position,k)?.visible===true);
    // Hold overlapping durations for adjudication instead of stacking uses.
    check(!s.effects.some(r=>r.spell===id&&r.target===k&&Conditions.inTime(s,r)));
  }
  return frame.positions;
}
function apply(s,c){
  for(const target of c.targets)s.effects.push({spell:id,caster:c.actor,target,rank:c.rank,
    instance:c.instance,concentration:false,start:s.clock,until:s.clock+seconds});
}
const rule=ceremony({id,level,casting:[1,'minute'],range:['point','feet',60],
  target:{kind:'creature',range:60,sight:false,max:6},duration:['timed','hour',1],
  seconds,material:'pearl',copper:10000,consume:true,inspect,apply});
function spec(row,grant){
  const result=rule.spec(row),rank=grant?.rank??level;
  check(integer(rank)&&rank>=level&&rank<=7);
  result.target.max=rank-1;
  return result;
}
// Rescore only the kept number through the ordinary resolver. Neither the
// discarded advantage die nor a fresh set of modifiers can enter the choice.
function score(kind,r,kept){
  const d20=n=>integer(n)&&n>=1&&n<=20;
  check(['attack','check','save'].includes(kind)&&r&&!r.automatic&&d20(kept)&&
    Array.isArray(r.die)&&[1,2].includes(r.die.length)&&r.die.every(d20)&&r.die.includes(r.kept)&&
    integer(r.mod)&&integer(r.dc)&&Array.isArray(r.extra)&&r.extra.every(n=>integer(n)&&n>0)&&
    integer(r.penalty??0)&&(r.penalty??0)>=0);
  const mod=r.extra.reduce((sum,v)=>sum+v,r.mod)-(r.penalty??0);
  const {crit,total,passes}=Roll.resolve({kind,mod,dc:r.dc},()=>kept);
  return {...structuredClone(r),kept,crit,total,passes};
}
function verify(s,e){
  check(e.reviewed===true&&e.suspended===true&&e.unresolved===true&&e.rolled===true&&
    e.spell===id&&stamp(e.token)&&e.active===s.turn.active&&integer(e.turn)&&e.turn===s.turnNo&&
    integer(e.instance)&&e.instance>0&&!s.turn.prompt&&!s.interrupt&&!s.pending&&!s.focusSave&&
    !s.pendingFall&&!s.review&&!s.suspendedBarbs&&!s.barbsVerdict&&!s.suspendedShunt&&!s.shuntVerdict);
  creature(s,e.actor);creature(s,e.source);
  if(e.kind==='attack'){
    creature(s,e.target);
    check(e.actor===e.source||e.actor===e.target);
  }else check(e.actor===e.source);
  check(equal(score(e.kind,e.roll,e.roll?.kept),e.roll));
}
function spend(s,e,draw){
  sync(s,e);check(!s.pendingFortune);
  verify(s,e);
  const rows=s.effects.filter(r=>r.spell===id&&r.target===e.actor&&Conditions.inTime(s,r));
  check(rows.length===1&&!rows[0].suppressed&&rows[0].instance===e.instance&&rows[0].caster===e.caster);
  const world=structuredClone(s),rolls=[];
  world.effects.splice(s.effects.indexOf(rows[0]),1);
  const extra=series(rolls,draw)(20);
  world.pendingFortune={event:structuredClone(e),clock:s.clock,extra,rolls};
  world.revision++;
  return world;
}
// Only the original writer receives this result, to apply within its own
// transaction. A cold continuation reuses the saved die and cannot draw.
function choose(s,e){
  sync(s,e);
  const p=s.pendingFortune,a=p?.event;
  check(a&&a.actor===e.actor&&a.token===e.token&&a.revision+1===s.revision&&a.stamp===e.stamp&&
    s.clock===p.clock&&e.reviewed===true&&['original','extra'].includes(e.choice)&&
    equal(p.rolls,[{sides:20,value:p.extra}]));
  verify(s,a);
  const alternate=score(a.kind,a.roll,p.extra);
  const roll=e.choice==='extra'?alternate:structuredClone(a.roll);
  roll.die.push(p.extra);
  const world=structuredClone(s);
  delete world.pendingFortune;world.revision++;
  return {world,verdict:{token:a.token,actor:a.actor,source:a.source,kind:a.kind,
    choice:e.choice,roll,rolls:structuredClone(p.rolls)}};
}
module.exports=Object.freeze({...rule,spec,spend,choose});
