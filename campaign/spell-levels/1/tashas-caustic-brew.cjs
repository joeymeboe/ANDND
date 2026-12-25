'use strict';
// TCE p. 115. The line determines the recipients once. Each failed save
// leaves acid on that creature even if it later moves away from the line.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,subject,sync,choice}=require('../../spell-rulings/host.cjs');
const {directed,victims}=require('../../spell-rulings/bursts.cjs');
const {hash,frame,same}=require('../../spell-world/surfaces.cjs');
const World=require('../../spell-world/targets.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Links=require('../../spell-engine/links.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {series,dice}=require('../../dm-spell-instant.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='tashas-caustic-brew',level=1,seconds=60;
const ranked=r=>Number.isSafeInteger(r)&&r>=level&&r<=7;
function spec(row,grant){
  check(row.id===id&&row.level===level&&ranked(grant?.rank??level)&&
    equal(row.range,['line','feet',30])&&equal(row.casting,[[1,'action']])&&
    row.tags.includes('concentration')&&equal(row.duration,[['timed','minute',1]])&&
    equal(row.saves,['dexterity'])&&equal(row.damageTypes,['acid'])&&
    equal(row.components,['V','S','M'])&&!row.costCp&&!row.consumes);
  return {local:true,target:{kind:'local'},focus:true,seconds,
    component:{verbal:true,somatic:true,material:{id:'rotten-food'}}};
}
function handler(lookup){
  function measure(s,q,scene,dc){
    sync(s,{actor:q.actor,revision:q.revision,stamp:s.sceneStamp});
    check(q.actor===s.turn.active&&q.id===id&&ranked(q.rank)&&equal(q.targets,[])&&
      !Object.hasOwn(q,'ready')&&!Object.hasOwn(q,'point')&&!Object.hasOwn(q,'condition')&&
      Number.isSafeInteger(dc)&&dc>0&&Number.isSafeInteger(s.clock+seconds)&&s.turnNo>=0);
    const a=choice(lookup(s,q.actor),q.decision);
    check(equal(a.subjects,[]));
    frame(s,q,scene,a,30);
    const cells=directed(s,q,scene,a,'line',30);
    const targets=victims(s,scene,a,s.units[q.actor].position,cells,'dex');
    const result={ids:targets.map(x=>x.id),cover:targets.map(x=>x.cover)};
    const effect={save:{ability:'dex',half:false}};
    Saves.validate(s,q,effect,result);
    // Combining two castings on the same creature requires a host ruling.
    check(!s.effects.some(r=>r.spell===id&&r.caster!==q.actor&&
      result.ids.includes(r.target)&&Conditions.inTime(s,r)));
    const auras=Saves.hasAuras(s)?Saves.measure(s,effect,result,scene):null;
    const {revision,...terms}=a;
    const seal=hash([q.decision,terms,dc,s.clock,s.turnNo,s.units,cells,targets,auras]);
    return {seal,targets};
  }
  function bind(s,q,scene,components,grant,debit){
    check(grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    const dc=grant.dc,{seal}=measure(s,q,scene,dc);
    return {result:{ids:[],dc,seal}};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    if(!c)return after;
    check(c.id===id&&!after.last.local&&equal(result.ids,c.targets)&&equal(before.units,after.units)&&
      before.clock===after.clock&&before.sceneStamp===after.sceneStamp&&before.turnNo===after.turnNo);
    const {seal,targets}=measure(before,{...after.last.choice,revision:before.revision},scene,result.dc);
    check(seal===result.seal);
    const n=structuredClone(after),die=series(n.last.rolls,draw);
    const current={...scene,revision:n.revision};
    n.last.events=targets.map(({id:k,cover})=>{
      const {save}=require('../5/circle-of-power.cjs').save(n,current,k,
        {key:'dex',dc:result.dc,cover,magical:true,half:false,causes:[]},die);
      if(!save.passes)n.effects.push({spell:id,caster:c.actor,instance:c.instance,rank:c.rank,target:k,
        concentration:true,start:n.clock,until:n.clock+seconds,lastTurn:n.turnNo});
      return {id:k,save};
    });
    n.last.local={id,instance:c.instance};
    return n;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
}
// Trusted follow-ups only. The host supplies a reviewed turn boundary or
// a reachable, adjudicated cleaning action, including water for a wash.
function source(s,e,k){
  sync(s,e);
  check(e.reviewed===true&&s.turn.active===e.actor&&e.turn===s.turnNo&&Number.isSafeInteger(e.turn)&&
    !s.pending&&!s.interrupt&&!s.review&&!s.turn.prompt&&!s.focusSave&&!s.pendingContacts&&!s.pendingFall);
  const u=subject(s,k);
  check(!u.dead&&u.kind!=='object');
  const rows=s.effects.filter(r=>r.spell===id&&r.target===k&&Conditions.inTime(s,r));
  const r=rows[0];
  check(rows.length===1&&r.caster===e.caster&&r.instance===e.instance&&r.concentration===true&&
    ranked(r.rank)&&r.until===r.start+seconds&&Number.isSafeInteger(r.lastTurn)&&r.lastTurn<=e.turn);
  return r;
}
function start(s,e,draw,sceneFor){
  const n=structuredClone(s),r=source(n,e,e.actor);
  check(e.kind==='start'&&r.lastTurn<e.turn);
  // Suppression still consumes this boundary. Restoration never bills
  // missed turns, and a repeated delivery cannot roll a second time.
  r.lastTurn=e.turn;
  const events=[];
  if(!r.suppressed){
    const auraScene=sceneFor?.(n,e.actor);
    if(auraScene)check(auraScene.revision===n.revision&&auraScene.id===n.units[e.actor].place);
    const event={id:e.actor,instance:r.instance,rolls:[]},die=series(event.rolls,draw);
    damage(n,event,{type:'acid',...dice(die,4,2*r.rank)},{magical:true,auraScene},die);
    events.push(event);
  }
  n.revision++;
  return {world:Links.reconcile(s,n),events};
}
function clean(s,e,scene){
  const n=structuredClone(s),r=source(n,e,e.target);
  const actor=subject(s,e.actor),target=subject(s,e.target);
  check(!r.suppressed&&e.reachable===true&&(e.kind==='scrape'||e.kind==='wash'&&e.waterAvailable===true)&&
    (e.actor!==e.target||r.lastTurn===e.turn)&&Conditions.traits(s,e.actor).canAct&&!actor.dead&&
    actor.kind!=='object'&&actor.place===target.place&&s.places?.[actor.place]?.authorized===true&&
    scene.revision===s.revision&&scene.id===actor.place&&(actor.width??1)===1&&(target.width??1)===1);
  const pick=World.bind(scene,e.actor,{kind:'creature',range:5,sight:false},[e.target]);
  check(same(pick.positions[0],actor.position)&&same(pick.positions[1],target.position));
  n.turn=Timing.use(s.turn,e.actor,'action',0);
  n.effects.splice(n.effects.indexOf(r),1);
  n.revision++;
  return Links.reconcile(s,n);
}
module.exports=Object.freeze({id,level,spec,handler,start,clean});
