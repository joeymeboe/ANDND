'use strict';
// Private host continuations. A player only sends an opaque decision and
// visible target IDs. Never expose the prepayment contact or exit tables.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {completed}=require('./spell-engine/completion.cjs');
const {subject,sync,valid,check}=require('./spell-rulings/host.cjs');
const {named,series,Conditions,World}=require('./dm-spell-instant.cjs');
const {graph,key,distance}=require('./spell-world/geometry.cjs');
const {land,blocked}=require('./spell-world/space.cjs');
const {location}=require('./spell-world/relocation.cjs');
const {ledger}=require('./spell-levels/shared/bonus.cjs');
const Saves=require('./spell-engine/saves.cjs');
const integer=Number.isSafeInteger;
const coords=p=>({q:p.q,r:p.r,z:p.z??0});
function frame(s,scene,place){
  const site=location(s,place);
  check(scene.revision===s.revision&&(!scene.id||scene.id===place)&&
    scene.cells.length===site.cells.length&&Array.isArray(s.effects));
  const points=new Set(scene.cells.map(key));
  check(points.size===site.cells.length&&site.cells.every(p=>points.has(key(p))));
  return graph(site);
}
function unit(s,scene,place,k){
  const u=subject(s,k),row=scene.entities.find(t=>t.id===k);
  check(row&&row.kind===(u.kind??'creature')&&u.place===place&&key(row.position)===key(u.position)&&
    !u.dead&&!u.destroyed&&u.occupies!==false&&[1,2,3,4].includes(u.width??1));
  return u;
}
function ray(scene,from,to,target){
  const line=scene.ray(from,to,target);
  check(line?.clear===true&&[0,2,5].includes(line.cover));
  return line;
}
function step(s,map,place,from,to,width=1){
  if(distance(from,to)!==5||(from.z??0)!==(to.z??0))return false;
  for(let i=0;i<width;i++)for(let j=0;j<width;j++){
    const shift=p=>({q:p.q+i,r:p.r+j,z:p.z??0});
    const a=shift(from),b=shift(to),edge=map.edge(a,b);
    if(!edge?.walk||edge.feet!==5||blocked(s,place,a,b))return false;
  }
  return true;
}
function shift(s,place,arrivals){
  if(!arrivals.length)return;
  const moved=land(s,s.revision,place,arrivals);
  check(moved.arrived);s.units=moved.state.units;
}
function save(s,scene,id,ability,dc,cover,draw,causes=[]){
  check(integer(subject(s,id).saves?.[ability])&&integer(dc)&&dc>0);
  if(!Saves.hasAuras(s))return Saves.save(s,id,ability,dc,cover,draw);
  return require('./spell-levels/5/circle-of-power.cjs').save(s,scene,id,
    {key:ability,dc,cover,magical:true,half:false,causes},draw).save;
}
function anchor(s,id,instance){
  const rows=s.effects.filter(t=>t.spell===id&&t.instance===instance&&t.anchor===true);
  check(rows.length<=1);
  const link=rows[0];
  return link&&!link.suppressed&&Conditions.inTime(s,link)?link:null;
}
function handler({id,timing='action',range,material,measure,apply}){
  function spec(row){
    check(row.id===id&&row.level===4&&equal(row.casting,[[1,timing]])&&row.tags.includes('concentration')&&
      equal(row.duration,[['timed','minute',1]])&&equal(row.range,['point','feet',range])&&
      row.components.join('')===(material?'VSM':'VS')&&!row.costCp&&!row.consumes);
    const component={verbal:true,somatic:true};
    if(material)component.material={id:material};
    return {local:true,target:{kind:'local'},component,focus:true,seconds:60};
  }
  function inspect(s,q,scene,dc){
    const a=named(s,q),place=subject(s,q.actor).place;
    check(place===a.place&&q.actor===s.turn.active&&q.id===id&&integer(q.rank)&&q.rank>=4&&q.rank<=7&&
      integer(dc)&&dc>0&&integer(s.clock)&&s.clock>=0&&integer(s.clock+60)&&integer(s.turnNo)&&s.turnNo>=0&&
      !Object.hasOwn(q,'point')&&!Object.hasOwn(q,'condition')&&!q.ready&&a.contactFree===true);
    const map=frame(s,scene,place);
    unit(s,scene,place,q.actor);
    const detail=measure(s,q,scene,a,map);
    const seal=createHash('sha256').update(JSON.stringify([a,s.units,s.walls,s.places[place]])).digest('hex');
    return structuredClone({ids:q.targets,actor:q.actor,rank:q.rank,place,stamp:s.sceneStamp,seal,
      start:s.clock,turn:s.turnNo,dc,detail});
  }
  function bind(s,q,scene,components,grant,debit){
    check(q.revision===s.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    return {result:inspect(s,q,scene,grant.dc)};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&equal(before.units,after.units)&&before.clock===after.clock&&
      equal(result,inspect(before,after.last.choice,scene,result.dc))&&
      !after.effects.some(e=>e.caster===c.actor&&e.concentration&&Conditions.inTime(after,e)));
    const s=structuredClone({...after,revision:before.revision});
    const link={spell:id,anchor:true,instance:c.instance,rank:c.rank,caster:c.actor,target:c.actor,
      concentration:true,start:s.clock,until:s.clock+60,place:result.place,dc:result.dc};
    s.effects.push(link);
    s.last.events=apply(s,scene,link,result.detail,series(s.last.rolls,draw));
    s.last.local={id,instance:c.instance};
    s.revision=c.instance;
    return s;
  }
  return {id,level:4,kind:'local-effect',spec,bind,finish};
}
// A stamped non-casting action, bonus action or reviewed end-turn event.
// The host owns the current turn, contact clearance and all legal movement.
function follow(s,e,scene,id,kind,cost,draw,apply){
  sync(s,e);
  check(e.kind===kind&&e.reviewed===true&&e.contactFree===true&&s.turn.active===e.actor&&
    integer(e.turn)&&e.turn===s.turnNo&&!s.turn.prompt&&!s.pending&&!s.interrupt&&!s.review&&!s.focusSave&&
    !s.pendingContacts&&!s.pendingFall&&!s.spellPath&&!s.travelPending&&integer(e.instance));
  const out=structuredClone(s),link=anchor(out,id,e.instance);
  check(link&&link.place===e.place&&link.concentration);
  const map=frame(out,scene,link.place);
  unit(out,scene,link.place,e.actor);
  if(cost){
    check(Conditions.traits(out,e.actor).canAct);
    if(cost==='bonus'){check(out.turn.bonus===true);out.turn.bonus=false}
    else {check(cost==='action'&&integer(out.turn.actions)&&out.turn.actions>0);out.turn.actions--}
  }
  const {rolls,die}=ledger(draw);
  const events=apply(out,link,map,die);
  out.lastContainment={spell:id,actor:e.actor,instance:e.instance,kind,turn:e.turn,events,rolls};
  out.revision++;
  return out;
}
module.exports={handler,anchor,follow,check,valid,integer,coords,World,Conditions,frame,unit,step,shift,save,
  key,distance,ray};
