'use strict';
// Private adapters for a paid cast and the later decisions of that instance.
// The host supplies measured, contact-free events. No raw client action,
// observer list, password or off-turn option may be passed into these hooks.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {completed}=require('./spell-engine/completion.cjs');
const {sync,stamp}=require('./spell-rulings/host.cjs');
const {named,series}=require('./dm-spell-instant.cjs');
const M=require('./dm-spell-containment.cjs');
const {frame,unit,check,integer,Conditions,World,coords}=M;
const {land}=require('./spell-world/space.cjs');
const Links=require('./spell-engine/links.cjs');
const Focus=require('./spell-focus.cjs');
const Attacks=require('./spell-engine/attacks.cjs');
const Roll=require('./spell-engine/rolls.cjs');
const sizes=['tiny','small','medium','large','huge','gargantuan'];
function size(u){
  check((u.kind??'creature')==='creature'&&sizes.includes(u.size));
  return sizes.indexOf(u.size);
}
function place(s,q,scene,a,map,range,width=1){
  const origin=coords(map.position(a.origin)),probe='spell-placement';
  World.bind(scene,q.actor,{kind:'point',range,sight:true},[],origin);
  check(!Object.hasOwn(s.units,probe)&&land({...s,units:{...s.units,[probe]:{width}}},
    s.revision,a.place,[{id:probe,position:origin}]).arrived);
  return origin;
}
function available(s){
  check(integer(s.turnNo)&&s.turnNo>=0&&!s.pendingContacts&&!s.pendingFall&&!s.travelPending&&!s.spellPath);
}
function agent({id,level,range,material,focus=true,measure,apply}){
  const seconds=focus?60:28800;
  function spec(row){
    check(row.id===id&&row.level===level&&equal(row.casting,[[1,'action']])&&
      equal(row.duration,[focus?['timed','minute',1]:['timed','hour',8]])&&
      row.tags.includes('concentration')===focus&&equal(row.range,['point','feet',range])&&
      row.components.join('')===(material?'VSM':'VS')&&!row.consumes&&!row.costCp);
    const component={verbal:true,somatic:true};
    if(material)component.material={id:material};
    return {local:true,component,target:{kind:'local'},focus,seconds};
  }
  function inspect(s,q,scene,stats){
    const a=named(s,q),place=a.place;
    available(s);
    check(a.contactFree===true&&s.turn.active===q.actor&&q.id===id&&
      integer(q.rank)&&q.rank>=level&&q.rank<=7&&!Object.hasOwn(q,'point')&&
      !Object.hasOwn(q,'condition')&&!q.ready&&integer(s.clock)&&s.clock>=0&&integer(s.clock+seconds)&&
      integer(stats.attack)&&integer(stats.dc)&&stats.dc>0&&integer(stats.modifier));
    const map=frame(s,scene,place);
    unit(s,scene,place,q.actor);
    const detail=measure(s,q,scene,a,map,stats);
    const seal=createHash('sha256').update(JSON.stringify([a,s.units,s.places[place],s.walls])).digest('hex');
    return structuredClone({actor:q.actor,rank:q.rank,ids:q.targets,place,stamp:s.sceneStamp,seal,
      start:s.clock,turn:s.turnNo,stats,detail});
  }
  function bind(s,q,scene,components,grant,debit){
    check(q.revision===s.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    const {dc,attack,stat}=grant;
    return {result:inspect(s,q,scene,{dc,attack,stat,modifier:attack-s.casters[q.actor].proficiency})};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&equal(before.units,after.units)&&before.clock===after.clock&&
      equal(result,inspect(before,after.last.choice,scene,result.stats))&&(!focus||!Focus.current(after,c.actor)));
    const s=structuredClone({...after,revision:before.revision});
    const link={spell:id,instance:c.instance,rank:c.rank,caster:c.actor,target:c.actor,concentration:focus,
      start:s.clock,until:s.clock+seconds,place:result.place,turn:s.turnNo,...result.stats};
    s.last.events=apply(s,scene,link,result.detail,series(s.last.rolls,draw));
    s.last.local={id,instance:c.instance};
    delete s.localChoice;
    s.revision=after.revision;
    return s;
  }
  return {id,level,kind:'local-effect',spec,bind,finish};
}
function live(s,id,e){
  const rows=s.effects.filter(r=>r.spell===id&&r.instance===e.instance&&r.caster===e.caster&&
    (id!=='confusion'||r.target===e.actor)&&Conditions.inTime(s,r)&&!r.suppressed);
  check(rows.length===1&&rows[0].place===e.place);
  const r=rows[0];
  if(r.concentration)check(Focus.current(s,r.caster)?.instance===r.instance);
  return r;
}
function remove(s,r){
  s.effects=s.effects.filter(t=>t.spell!==r.spell||t.caster!==r.caster||
    t.instance!==r.instance||t.target!==r.target);
}
// Events from movement, damage and crossing sensors run outside initiative.
// Other operations must match the holder of the current turn.
function follow(s,e,scene,id,kind,cost,draw,apply){
  sync(s,e);available(s);
  check(e.kind===kind&&e.reviewed===true&&e.contactFree===true&&e.turn===s.turnNo&&
    !s.turn.prompt&&!s.pending&&!s.interrupt&&!s.review&&!s.focusSave&&integer(e.instance));
  const out=structuredClone(s),link=live(out,id,e),map=frame(out,scene,e.place);
  if(cost!=='event'){
    check(e.actor===s.turn.active);
    unit(out,scene,e.place,e.actor);
    if(cost){
      check(Conditions.traits(out,e.actor).canAct);
      if(cost==='bonus'){check(out.turn.bonus===true);out.turn.bonus=false}
      else{check(cost==='action'&&integer(out.turn.actions)&&out.turn.actions>0);out.turn.actions--}
    }
  }
  const rolls=[],events=apply(out,link,map,series(rolls,draw));
  out.lastAgent={id,instance:e.instance,actor:e.actor,kind,turn:e.turn,rolls,events};
  out.revision++;
  return Links.reconcile(s,out);
}
function damage(s,scene,event,die,type,sides,count,flat=0,magical=true){
  const crit=event.attack?.crit??false;
  const part={type,...Roll.dice(die,sides,count,flat,crit)};
  Attacks.damage(s,event,part,{auraScene:scene,magical,crit},die);
  return event;
}
module.exports={...M,agent,follow,remove,place,stamp,Roll,Attacks,damage,size};
