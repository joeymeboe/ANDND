// Host-only control spells. An opaque, reviewed offer supplies the area or
// named subjects. No private observer facts or derived victims in a quote.
'use strict';
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:same}=require('node:util');
const {check,choice,subject,sync,stamp,valid}=require('./host.cjs');
const {completed}=require('../spell-engine/completion.cjs');
const W=require('../spell-world/targets.cjs');
const {distance,key}=require('../spell-world/geometry.cjs');
const Conditions=require('../spell-engine/conditions.cjs');
const {save}=require('../spell-engine/saves.cjs');
const Focus=require('../spell-focus.cjs');
const integer=Number.isSafeInteger;
// Keep imports explicit and lazy. Follow-up rules use the same guards.
const spells=new Map([
  ['catnap',()=>require('../spell-levels/3/catnap.cjs')],
  ['hypnotic-pattern',()=>require('../spell-levels/3/hypnotic-pattern.cjs')],
  ['fear',()=>require('../spell-levels/3/fear.cjs')],
  ['enemies-abound',()=>require('../spell-levels/3/enemies-abound.cjs')],
  ['incite-greed',()=>require('../spell-levels/3/incite-greed.cjs')],
  ['fast-friends',()=>require('../spell-levels/3/fast-friends.cjs')]
]);
function die(draw,rolls){
  return sides=>{
    const value=draw(sides,rolls.length);
    check(integer(value)&&value>0&&value<=sides);
    rolls.push({sides,value});return value;
  };
}
function handler(id,lookup){
  check(spells.has(id)&&typeof lookup==='function');
  const h=spells.get(id)(),level=3,focus=!!h.ability;
  function spec(row){
    const duration=h.seconds===3600?['timed','hour',1]:['timed','minute',h.seconds/60];
    check(row.id===id&&row.level===level&&same(row.casting,[[1,'action']])&&
      same(row.duration,[duration])&&row.tags.includes('concentration')===focus&&
      same(row.range,[id==='fear'?'cone':'point','feet',h.feet])&&
      row.components.join('')===h.components&&!row.consumes&&(row.costCp??0)===(h.material?.minCopper??0)&&
      (!focus||same(row.saves,[h.ability==='wis'?'wisdom':'intelligence'])));
    const component={verbal:h.components.includes('V'),somatic:h.components.includes('S')};
    if(h.material)component.material=h.material;
    return {local:true,component,target:{kind:'local'},focus,seconds:h.seconds};
  }
  function inspect(s,q,scene,dc){
    const u=subject(s,q.actor),place=u.place;
    check(q.id===id&&q.actor===s.turn.active&&q.revision===s.revision&&scene.revision===s.revision&&
      scene.id===place&&s.places?.[place]?.authorized===true&&stamp(s.sceneStamp)&&valid(q.decision)&&
      !q.ready&&!Object.hasOwn(q,'condition')&&!Object.hasOwn(q,'point')&&
      Array.isArray(q.targets)&&integer(q.rank)&&q.rank>=level&&q.rank<=7&&
      (!focus||integer(dc)&&dc>0));
    const a=choice(lookup(s,q.actor),q.decision);
    check(a.reviewed===true&&a.actor===q.actor&&a.spell===id&&a.rank===q.rank&&a.place===place&&
      a.revision===s.revision&&a.stamp===s.sceneStamp&&same(a.subjects,q.targets));
    const pick=h.selection(s,q,a),selection=W.bind(scene,q.actor,pick.spec,q.targets,pick.point);
    const {ids}=selection.result;
    check([q.actor,...ids].every((k,i)=>{
      const t=subject(s,k);
      return t.place===place&&key(t.position)===key(selection.positions[i])&&t.kind!=='object';
    }));
    const recipients=[];
    for(const k of ids){
      const t=subject(s,k);
      if(pick.spec.area&&t.dead)continue;
      check(!t.dead&&integer(t.hp)&&t.hp>=0&&Array.isArray(t.conditionImmunities));
      if(!h.eligible(s,k,a))continue;
      check(!s.effects.some(r=>r.spell===id&&r.target===k&&Conditions.inTime(s,r)&&(!focus||r.caster!==q.actor)));
      const immune=h.immune?.(s,k)??(h.condition&&Conditions.immunities(s,k).has(h.condition));
      if(focus&&!(immune&&h.automatic))check(integer(t.saves?.[h.ability]));
      recipients.push({id:k,immune:!!immune});
    }
    // A counter decision can advance revision. Its other inputs must agree.
    const {revision:ignore,...terms}=a,{revision:skip,...mask}=selection;
    const seal=createHash('sha256').update(JSON.stringify([q.decision,terms,dc,s.sceneStamp,s.clock,
      s.units,mask,recipients])).digest('hex');
    return {seal,recipients,offer:a};
  }
  function bind(s,q,scene,components,grant,debit){
    check(grant.id===id&&grant.rank===q.rank&&debit.pool===grant.pool);
    const dc=focus?grant.dc:null;
    const {seal,offer}=inspect(s,q,scene,dc);
    h.presentation?.(offer,components);
    return {result:{ids:[...q.targets],seal,dc}};
  }
  function finish(before,after,scene,result,draw){
    const cast=completed(before,after);
    check(cast?.id===id&&!after.last.local&&same(result.ids,cast.targets)&&before.clock===after.clock&&
      before.sceneStamp===after.sceneStamp&&same(before.units,after.units));
    const {seal,recipients}=inspect(before,{...after.last.choice,revision:before.revision},scene,result.dc);
    check(seal===result.seal);
    const out=structuredClone(after),roll=die(draw,out.last.rolls);
    const {actor:caster,rank,instance}=cast;
    // Resolve simultaneous saves before dropping any existing concentration.
    out.last.events=recipients.map(({id:target,immune})=>{
      const event={id:target};
      if(immune)event.immune=true;
      if(focus)event.save=immune&&h.automatic?{passes:true,automatic:true,die:[],dc:result.dc}:
        save(after,target,h.ability,result.dc,0,roll);
      return event;
    });
    for(const e of out.last.events){
      if(e.save?.passes)continue;
      h.failed?.(out,e.id);
      if(e.immune)continue;
      const r={spell:id,target:e.id,caster,rank,instance,start:out.clock,until:out.clock+h.seconds,concentration:focus};
      if(focus)r.dc=result.dc;
      if(h.condition){
        r.condition=h.condition;
        e.conditionId=r.conditionId=id+'-'+instance+'-'+e.id;
      }
      out.effects.push(r);
      h.enter?.(out,r);
    }
    if(h.incapacitates)for(const e of out.last.events)
      if(e.conditionId&&out.casters[e.id])Focus.release(out,e.id);
    out.last.local={id,instance};
    return out;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
}
function live(s,id,target){
  subject(s,target);
  const rows=s.effects.filter(r=>r.spell===id&&r.target===target&&!r.suppressed&&Conditions.inTime(s,r)&&
    (!r.condition||Conditions.list(s,target).some(c=>c.id===r.conditionId&&c.kind===r.condition)));
  check(rows.length<=1);
  return rows[0];
}
function reviewed(s,e){
  sync(s,e);
  check(e.reviewed===true&&!s.interrupt&&!s.pending&&!s.pendingContacts&&!s.pendingFall&&!s.review&&!s.turn.prompt);
}
function stage(s,id,e,target=e.actor){
  reviewed(s,e);
  const r=live(s,id,target);
  check(r&&r.instance===e.instance&&r.caster===e.caster&&(!r.concentration||Focus.current(s,r.caster)?.instance===r.instance));
  const out=structuredClone(s),row=out.effects[s.effects.indexOf(r)];
  out.revision++;
  return {out,row};
}
function remove(out,row){
  check(out.effects.includes(row));out.effects.splice(out.effects.indexOf(row),1);
}
function wake(s,e,id){
  const {out,row}=stage(s,id,e,e.target);
  if(e.kind==='damage')check(e.actor===row.target&&integer(e.amount)&&e.amount>0);
  else{
    const a=subject(s,e.actor),t=subject(s,row.target);
    check(e.kind==='shake'&&e.actor!==row.target&&s.turn.active===e.actor&&s.turn.actions>0&&
      Conditions.traits(s,e.actor).canAct&&a.place===t.place&&distance(a.position,t.position)<=5&&e.clear===true);
    out.turn.actions--;
  }
  remove(out,row);return out;
}
// Recheck one approved event, including events (such as harm) on another
// creature's turn. Drain rolls once, in order, without altering the sheet.
function repeat(out,row,ability,draw,advantage=false){
  const u=subject(out,row.target),m=u.saveModifiers?.[ability]??{};
  const view=advantage?{...out,units:{...out.units,[row.target]:{...u,saveModifiers:{
    ...u.saveModifiers,[ability]:{...m,advantage:(m.advantage??0)+1}}}}}:out;
  const rolls=[],result=save(view,row.target,ability,row.dc,0,die(draw,rolls));
  out.lastInfluence={target:row.target,instance:row.instance,save:result,rolls};
  if(result.passes)remove(out,row);
  return result.passes;
}
function onTurn(s,e,id){
  const staged=stage(s,id,e);
  check(s.turn.active===e.actor&&integer(e.turn)&&e.turn===s.turnNo&&e.turn>(staged.row.closedTurn??-1));
  return staged;
}
// The room adjudicates hazards and resolves opportunities. Recheck every
// selected edge with the actual walking reducer, including remaining feet,
// barriers and contacts. Never teleport a compelled creature.
function travel(s,e,id){
  const {out,row}=onTurn(s,e,id);
  const t=subject(out,e.actor),c=subject(out,e.caster),away=id==='fear';
  const map=choice(s.places,t.place);
  check(e.kind==='walk'&&t.place===c.place&&map.authorized===true&&Array.isArray(e.path)&&
    e.maximum===true&&e.safe===true&&e.reactionsSettled===true&&row.movedTurn!==e.turn);
  row.movedTurn=e.turn;
  if(!e.path.length){
    check(e.nowhere===true||!away&&distance(t.position,c.position)<=5);
    return out;
  }
  const traits=Conditions.traits(out,e.actor);
  check(traits.canMove&&e.nowhere!==true&&integer(t.remaining)&&t.remaining>=0);
  if(away){
    check(traits.canAct&&out.turn.actions>0&&integer(t.speedFeet)&&t.speedFeet>0);
    out.turn.actions--;t.remaining+=t.speedFeet;
  }
  const origin=distance(t.position,c.position);
  let prior=origin;
  for(const point of e.path){
    const now=distance(point,c.position);
    check(away?now>=prior:prior>5&&now<=prior);
    prior=now;
  }
  check(away?prior>origin:prior<origin);
  const {run}=require('../spell-world/path.cjs');
  const {world}=run(out,map,{kind:'walk',revision:out.revision,subject:e.actor,path:e.path});
  world.revision=out.revision;
  return world;
}
function turnEnd(s,e,id,draw){
  const {out,row}=onTurn(s,e,id);
  check(e.kind==='end-turn'&&typeof e.attempt==='boolean'&&row.movedTurn===e.turn&&
    !s.spellPath&&!subject(s,e.actor).dead);
  if(id==='fear')check(typeof e.lineOfSight==='boolean'&&(!e.attempt||!e.lineOfSight));
  row.closedTurn=e.turn;
  if(e.attempt)repeat(out,row,'wis',draw);
  return out;
}
module.exports={handler,live,stage,remove,wake,repeat,die,reviewed,travel,turnEnd};
