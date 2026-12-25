'use strict';
// PHB 2014 pp. 234–235. Command authority lives on the exact charm link,
// never in a creature's owner, team, profile or initiative assignment.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,named,World,Conditions,series}=require('../../dm-spell-instant.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {choice,subject,valid}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {location}=require('../../spell-world/relocation.cjs');
const {current}=require('../../spell-focus.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const spells=['dominate-beast','dominate-person'];
const integer=Number.isSafeInteger;
const target={kind:'creature',range:60,sight:true};
function wisdom(s,scene,k,dc,draw,fighting=false){
  const unit=s.units[k],mods=unit.saveModifiers?.wis??{};
  const view=fighting?{...s,units:{...s.units,[k]:{...unit,saveModifiers:{...unit.saveModifiers,
    wis:{...mods,advantage:(mods.advantage??0)+1}}}}}:s;
  return require('../5/circle-of-power.cjs').save(view,scene,k,
    {key:'wis',dc,magical:true,half:false,cover:0,causes:['charmed']},draw).save;
}
// Inside a settled damage packet, never a player request. Temporary HP can
// absorb damage. A hit reduced to zero cannot trigger this save. Simultaneous
// damage supplies the same pre-impact defense snapshot for each recipient.
function onDamage(s,event,draw,scene,defenseState=s){
  if(!event.delta.damage)return;
  const rows=s.effects.filter(e=>spells.includes(e.spell)&&e.target===event.id&&
    !e.suppressed&&Conditions.inTime(s,e));
  if(!rows.length)return;
  const [row]=rows;
  check(rows.length===1&&!event.domination&&integer(event.delta.damage)&&event.delta.damage>0);
  const {spell,caster,target,instance,dc}=row;
  if(s.units[target].dead){
    H.remove(s,row);
    event.domination={spell,caster,instance,ended:true,dead:true};
    return;
  }
  if(H.live(s,spell,target)!==row)return;
  // The initial host finding of combat advantage is not a lasting modifier.
  const save=wisdom(defenseState,scene,target,dc,draw);
  if(save.passes)H.remove(s,row);
  event.domination={spell,caster,instance,save,ended:save.passes};
}
function samePlane(s,row){
  const plane=k=>location(s,subject(s,k).place).plane;
  const home=plane(row.caster);
  return typeof home==='string'&&home.length>0&&home===plane(row.target);
}
function domination(id,level,type){
  const seconds=rank=>{
    check(integer(rank)&&rank>=level&&rank<=7);
    return [60,600,3600,28800][rank-level];
  };
  function spec(row,grant){
    check(row.id===id&&row.level===level&&row.tags.includes('concentration')&&
      equal(row.components,['V','S'])&&equal(row.casting,[[1,'action']])&&
      equal(row.range,['point','feet',60])&&equal(row.duration,[['timed','minute',1]])&&
      equal(row.saves,['wisdom']));
    return {local:true,target:{...target},seconds:seconds(grant?.rank??level),focus:true,
      component:{verbal:true,somatic:true}};
  }
  function measure(s,q,scene,dc){
    const approval=named(s,q),k=q.targets[0],u=subject(s,k),caster=subject(s,q.actor);
    check(q.id===id&&q.actor===s.turn.active&&q.actor!==k&&q.targets.length===1&&
      !Object.hasOwn(q,'condition')&&scene.revision===s.revision&&approval.target===k&&
      typeof approval.fighting==='boolean'&&integer(dc)&&dc>0&&
      integer(s.clock)&&s.clock>=0&&integer(s.clock+seconds(q.rank)));
    check(u.kind!=='object'&&!u.dead&&u.type===type&&integer(u.saves?.wis)&&
      Array.isArray(u.conditionImmunities)&&caster.place===u.place&&scene.id===u.place&&
      !Conditions.list(s,q.actor).some(c=>c.kind==='blinded'));
    check(!s.effects.some(e=>spells.includes(e.spell)&&e.target===k&&
      Conditions.inTime(s,e)&&e.caster!==q.actor));
    const frame=World.bind(scene,q.actor,target,q.targets);
    check(key(frame.positions[0])===key(caster.position)&&key(frame.positions[1])===key(u.position));
    const auras=Saves.hasAuras(s)?Saves.measure(s,{save:{},repeat:{condition:'charmed'}},frame.result,scene):null;
    return {ids:[k],dc,stamp:s.sceneStamp,start:s.clock,place:u.place,positions:frame.positions,
      fighting:approval.fighting,immune:Conditions.immunities(s,k).has('charmed'),auras};
  }
  function bind(s,q,scene,components,grant,debit){
    check(q.revision===s.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    return {result:measure(s,q,scene,grant.dc)};
  }
  function finish(before,after,scene,result,draw){
    const cast=completed(before,after);
    check(cast?.id===id&&!after.last.local&&before.clock===after.clock&&equal(before.units,after.units)&&
      equal(result,measure(before,after.last.choice,scene,result.dc)));
    const {actor:caster,rank,instance}=cast,[k]=cast.targets;
    const out=structuredClone(after),event={id:k};
    // Reuse the measured pre-commit frame after replacing the old focus.
    const staged={...out,revision:before.revision};
    event.save=wisdom(staged,scene,k,result.dc,series(out.last.rolls,draw),result.fighting);
    if(result.immune)event.immune=true;
    else if(!event.save.passes){
      event.conditionId=id+'-'+instance+'-'+k;
      out.effects.push({spell:id,caster,target:k,instance,rank,dc:result.dc,
        condition:'charmed',conditionId:event.conditionId,concentration:true,
        start:out.clock,until:out.clock+seconds(rank)});
    }
    out.last.events=[event];out.last.local={id,instance};
    return out;
  }
  function authority(s,k){
    const row=H.live(s,id,k);
    if(!row||s.units[k].dead||s.units[k].type!==type||!samePlane(s,row)||
      current(s,row.caster)?.instance!==row.instance||Conditions.traits(s,row.caster).incapacitated)return null;
    const precise=integer(row.through)&&integer(s.turnNo)&&s.turnNo<=row.through;
    return {caster:row.caster,instance:row.instance,precise,order:row.order??null};
  }
  // A trusted host supplies the exact simple task, next caster-turn boundary
  // or legal reaction. This never grants movement or an extra action.
  function command(s,e){
    const {out,row}=H.stage(s,id,e,e.target);
    const control=authority(s,e.target),a=choice(s.dominateOrders?.[e.actor],e.option);
    check(control&&control.caster===e.actor&&!s.focusSave&&Conditions.traits(s,e.actor).canAct&&
      a.approved===true&&a.actor===e.actor&&a.spell===id&&a.instance===e.instance&&
      a.target===e.target&&a.revision===s.revision&&a.stamp===s.sceneStamp&&
      integer(s.turnNo)&&a.turn===s.turnNo);
    if(a.kind==='order'){
      check(a.simple===true&&valid(a.task));
      row.order=a.task;
    }else if(a.kind==='complete'){
      check(valid(a.task)&&row.order===a.task);
      delete row.order;
    }else if(a.kind==='precise'){
      check(s.turn.active===e.actor&&s.turn.actions>0&&integer(a.nextCasterTurn)&&a.nextCasterTurn>s.turnNo);
      out.turn.actions--;
      row.through=a.nextCasterTurn;
    }else{
      check(a.kind==='reaction'&&a.legal===true&&control.precise&&Conditions.traits(s,e.target).canAct&&
        !Conditions.traits(s,e.actor).noReaction&&!Conditions.traits(s,e.target).noReaction&&
        s.turn.reactions[e.actor]&&s.turn.reactions[e.target]);
      out.turn.reactions[e.actor]=out.turn.reactions[e.target]=false;
    }
    return out;
  }
  return {id,level,kind:'local-effect',spec,bind,finish,authority,command};
}
module.exports=Object.freeze({...domination('dominate-beast',4,'beast'),domination,onDamage});
