'use strict';
// PHB 2014 p. 280. Each exertion uses a reviewed local choice, never a
// client path or an assumed destination. The caster retains concentration
// through a lost contest and may select another subject on a later action.
const {timed,action}=require('./mislead.cjs');
const {World,Conditions,check,named,series}=require('../../dm-spell-instant.cjs');
const {graph,key,distance}=require('../../spell-world/geometry.cjs');
const {empty,location}=require('../../spell-world/relocation.cjs');
const {blocked}=require('../../spell-world/space.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const id='telekinesis',target={kind:'either',range:60,sight:true};
function measure(s,q,scene){
  const proof=named(s,q),actor=s.units[q.actor],subject=q.targets[0],u=s.units[subject];
  check(proof.target===subject&&proof.place===actor.place&&u.place===actor.place&&
    Number.isSafeInteger(s.turnSerial)&&!u.dead&&!u.destroyed&&proof.contactFree===true&&
    Number.isSafeInteger(s.casters[q.actor].proficiency));
  const map=graph(location(s,u.place)),object=u.kind==='object';
  const data={subject,object,from:map.position(u.position),turn:s.turnSerial,mode:proof.mode,
    proficiency:s.casters[q.actor].proficiency};
  if(object){
    check(Number.isFinite(u.weightLb)&&u.weightLb>=0&&u.weightLb<=1000&&
      Object.hasOwn(u,'carriedBy')&&Object.hasOwn(u,'wornBy')&&u.instance);
    data.holder=u.wornBy??u.carriedBy;
    check(data.holder===null||typeof data.holder==='string'&&proof.removalReviewed===true&&
      (!u.wornBy||!u.carriedBy||u.wornBy===u.carriedBy)&&s.units[data.holder]?.place===u.place&&
      key(s.units[data.holder].position)===key(u.position));
    data.weight=u.weightLb;data.instance=u.instance;
  }else{
    check(['tiny','small','medium','large','huge'].includes(u.size)&&(u.width??1)===1);
    data.holder=subject;data.size=u.size;
  }
  if(data.holder!==null){
    const holder=s.units[data.holder];
    check(holder.kind!=='object'&&!holder.dead&&Number.isSafeInteger(holder.mods?.str));
    data.str=holder.mods.str;
  }
  if(proof.mode==='open'){
    check(object&&data.holder===null&&u.closable===true&&u.closed===true&&
      proof.openAllowed===true&&!u.arcaneLock&&Array.isArray(u.fasteners)&&!u.fasteners.some(x=>x.engaged));
    return data;
  }
  check(proof.mode==='move'&&proof.movementReviewed===true&&Array.isArray(proof.path)&&
    (!object||u.fixed===false)&&typeof proof.airborne==='boolean');
  let previous=data.from,feet=0;
  for(const point of proof.path){
    const to=map.position(point),edge=map.edge(previous,to);
    check(edge?.walk&&!blocked(s,u.place,previous,to)&&distance(actor.position,to)<=60&&
      (key(to)===key(data.from)||empty(s,u.place,to)));
    feet+=edge.feet;check(feet<=30);previous=to;
  }
  check(!object||!proof.airborne);
  return {...data,path:proof.path,to:previous,airborne:proof.airborne};
}
function drop(link){
  delete link.condition;delete link.conditionId;delete link.grippedOn;delete link.suspended;
  link.target=link.caster;
}
function exert(s,link,data,draw){
  const {subject,object,holder,turn}=data,u=s.units[subject];
  check(turn>(link.attemptedOn??-1));
  if(link.target!==subject)drop(link);
  link.attemptedOn=turn;
  const result={subject,success:true,mode:data.mode};
  if(holder!==null){
    const opposed=abilityCheck(s,link.caster,{mod:link.mod,dc:0},draw);
    const strength=abilityCheck(s,holder,{mod:data.str,dc:opposed.total},draw);
    result.success=opposed.total>strength.total;
    result.totals=[opposed.total,strength.total];
  }
  if(!result.success)return result;
  if(data.mode==='open')u.closed=false;
  else{
    u.position={...data.to};
    if(object){u.wornBy=null;u.carriedBy=null}
    else Object.assign(link,{target:subject,condition:'restrained',conditionId:id+'-'+link.instance+'-'+subject,
      grippedOn:turn,suspended:data.airborne});
  }
  return result;
}
function apply(s,link,data,stats,draw){
  link.mod=stats.attack-data.proficiency;
  s.last.events=[exert(s,link,data,draw)];
  s.effects.push(link);
}
const rule=timed({id,components:'VS',duration:['minute',10],seconds:600,
  target,range:['feet',60],decision:true,measure,apply});
function repeat(s,e,scene,draw){
  const out=action(s,e),link=rule.active(out,e.actor,e.instance);
  check(link&&e.id===id&&e.rank===link.rank&&!s.pendingContacts&&!s.spellPath);
  World.bind(scene,e.actor,target,e.targets);
  const data=measure(s,e,scene),rolls=[];
  const result=exert(out,link,data,series(rolls,draw));
  out.lastGrip={instance:e.instance,result,rolls};return out;
}
// Invoke at the caster's next turn end even if no attempt was made.
function endTurn(s,actor,turn){
  check(s.turn.active===actor&&s.turnSerial===turn&&Number.isSafeInteger(turn));
  for(const e of s.effects)if(e.spell===id&&e.caster===actor&&e.grippedOn<turn)drop(e);
}
module.exports=Object.freeze({...rule,repeat,endTurn});
