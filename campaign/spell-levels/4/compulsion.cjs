'use strict';
// PHB 2014 p. 224. The world host establishes hearing and movement. A
// direction is not a destination, a safe path or permission to skip reactions.
const {isDeepStrictEqual:equal}=require('node:util');
const World=require('../../spell-world/targets.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const Focus=require('../../spell-focus.cjs');
const {stamp,sync}=require('../../spell-rulings/host.cjs');
const id='compulsion',level=4,seconds=60;
const check=ok=>{if(!ok)throw Error('Unavailable Compulsion decision.')};
const integer=Number.isSafeInteger;
const target=Object.freeze({kind:'creature',range:30,sight:true,max:1e6});
function spec(row){
  check(row.id===id&&row.level===level&&row.components.join('')==='VS'&&row.tags.includes('concentration')&&
    equal(row.casting,[[1,'action']])&&equal(row.range,['point','feet',30])&&
    equal(row.duration,[['timed','minute',1]])&&equal(row.saves,['wisdom']));
  return {local:true,component:{verbal:true,somatic:true},target,focus:true,seconds};
}
function measure(s,q,scene,dc){
  const proof=s.compulsionHearing;
  check(q.id===id&&integer(q.rank)&&q.rank>=level&&q.rank<=7&&integer(dc)&&dc>0&&
    !Object.hasOwn(q,'condition')&&!Object.hasOwn(q,'decision')&&integer(s.clock+seconds)&&
    stamp(s.sceneStamp)&&proof?.reviewed===true&&proof.actor===q.actor&&proof.revision===q.revision&&
    proof.stamp===s.sceneStamp&&Array.isArray(proof.heardBy)&&
    !Conditions.list(s,q.actor).some(c=>c.kind==='blinded'));
  const frame=World.bind(scene,q.actor,target,q.targets);
  const subjects=frame.result.ids.map(key=>{
    const u=s.units[key];
    check(u&&u.kind!=='object'&&!u.dead&&proof.heardBy.includes(key)&&u.canHear!==false&&
      !Conditions.list(s,key).some(c=>c.kind==='deafened'));
    // Do not spend a slot on competing directions without a stacking ruling.
    check(!s.effects.some(r=>r.spell===id&&r.target===key&&r.caster!==q.actor&&Conditions.inTime(s,r)));
    const immune=Conditions.immunities(s,key).has('charmed');
    check(immune||integer(u.saves?.wis));
    return {id:key,immune,mod:immune?null:u.saves.wis};
  });
  Object.assign(frame.result,{dc,subjects,positions:frame.positions,stamp:proof.stamp});
  return frame;
}
function bind(s,q,scene,components,grant,debit){
  check(s.revision===q.revision&&s.turn.active===q.actor&&grant.id===id&&
    grant.rank===q.rank&&grant.pool===debit.pool);
  return measure(s,q,scene,grant.dc);
}
function wisdom(s,key,dc,rolls,draw){
  if(Conditions.immunities(s,key).has('charmed'))return {passes:true,automatic:true,die:[],dc};
  return save(s,key,'wis',dc,0,sides=>{
    const value=draw(sides,rolls.length);
    rolls.push({sides,value});return value;
  });
}
function finish(before,after,scene,result,draw){
  const cast=completed(before,after);
  check(cast?.id===id&&!after.last.local&&before.sceneStamp===after.sceneStamp&&
    equal(measure(before,after.last.choice,scene,result.dc).result,result));
  const out=structuredClone(after),{actor,rank,instance}=cast;
  out.last.events=cast.targets.map(key=>({id:key,save:wisdom(out,key,result.dc,out.last.rolls,draw)}));
  for(const e of out.last.events)if(!e.save.passes){
    // Susceptibility to charm gates the save. The effect itself does not
    // grant the charmed condition or alter the recipient's action budget.
    out.effects.push({spell:id,caster:actor,target:e.id,rank,instance,concentration:true,
      start:out.clock,until:out.clock+seconds,dc:result.dc});
  }
  out.last.local={id,instance};
  return out;
}
function verify(s,e,caster){
  sync(s,e);
  check(e.reviewed===true&&integer(e.turn)&&e.turn>=0&&s.turnNo===e.turn&&s.turn.active===e.actor&&
    !s.pending&&!s.review&&!s.interrupt&&!s.pendingFall&&!s.turn.prompt);
  const live=Focus.current(s,caster);
  check(live?.spell===id&&live.instance===e.instance);
}
const active=(s,r)=>r.spell===id&&r.concentration&&!r.suppressed&&Conditions.inTime(s,r);
// Reviewed initiative supplies each recipient's next global turn. One
// shared direction costs the caster a bonus action, never a second slot.
function designate(s,e){
  verify(s,e,e.actor);
  const d=e.direction;
  check(e.kind==='designate'&&s.turn.bonus===true&&Conditions.traits(s,e.actor).canAct&&
    integer(d?.q)&&integer(d.r)&&(d.q!==0||d.r!==0)&&
    Object.keys(d).every(k=>k==='q'||k==='r'));
  const next=structuredClone(s);
  const rows=next.effects.filter(r=>active(s,r)&&r.caster===e.actor&&r.instance===e.instance);
  check(rows.length&&e.nextTurns&&Object.keys(e.nextTurns).length===rows.length&&
    new Set(Object.values(e.nextTurns)).size===rows.length);
  for(const r of rows){
    const turn=e.nextTurns[r.target];
    check(integer(turn)&&turn>e.turn&&(r.lastDirection??-1)<e.turn&&
      (!r.directive||r.directive.turn<e.turn)&&!s.units[r.target].dead&&
      s.effects.filter(x=>active(s,x)&&x.target===r.target).length===1);
    r.lastDirection=e.turn;
    r.directive={issued:e.turn,turn,direction:{q:d.q,r:d.r}};
  }
  next.turn.bonus=false;next.revision++;
  return next;
}
// A stamped end-of-turn receipt closes precisely one instruction. The host
// attests maximum legal movement, including zero when travel was blocked.
// A voluntary repeat save requires actual movement under that instruction.
function endTurn(s,e,draw){
  verify(s,e,e.caster);
  const rows=s.effects.filter(r=>active(s,r)&&r.target===e.actor);
  const r=rows[0],d=r?.directive;
  check(e.kind==='end-turn'&&rows.length===1&&r.caster===e.caster&&r.instance===e.instance&&
    d?.turn===e.turn&&d.issued===e.issued&&equal(d.direction,e.direction)&&
    e.maximum===true&&e.hazardsReviewed===true&&e.reactionsSettled===true&&
    integer(e.feet)&&e.feet>=0&&typeof e.attempt==='boolean'&&(!e.attempt||e.feet>0)&&!s.units[e.actor].dead);
  const next=structuredClone(s),link=next.effects[s.effects.indexOf(r)],rolls=[];
  const result=e.attempt?wisdom(next,e.actor,r.dc,rolls,draw):null;
  if(result?.passes)next.effects.splice(next.effects.indexOf(link),1);
  else delete link.directive;
  next.lastCompulsion={actor:e.actor,caster:e.caster,instance:e.instance,turn:e.turn,feet:e.feet,save:result,rolls};
  next.revision++;
  return next;
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,bind,finish,designate,endTurn});
