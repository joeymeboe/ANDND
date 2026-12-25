'use strict';
// Private review helpers. Never reconstruct a missing body, ray or item
// from the caller's spell choice.
const {check,valid,subject}=require('../../spell-rulings/host.cjs');
const {same,has}=require('../../spell-world/surfaces.cjs');
const {ignite}=require('../../spell-world/ignition.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Circle=require('../../spell-levels/5/circle-of-power.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {count}=require('../../spell-engine/cantrips.cjs');
const integer=Number.isSafeInteger;

function effect(d,s,q,dc){
  const n=d.level?d.dice+q.rank-1:count(s.casters[q.actor].characterLevel);
  return {dc,save:{ability:d.ability,half:d.half},damage:{type:d.type,sides:d.sides,count:n}};
}
function prepare(s,q,scene,d,rows){
  const selection={ids:rows.map(r=>r.id),cover:rows.map(r=>r.cover)};
  const formula=effect(d,s,q,null);
  Saves.validate(s,q,formula,selection);
  for(const id of selection.ids)check(s.units[id].kind!=='object');
  const auras=Saves.hasAuras(s)?Saves.measure(s,formula,selection,scene):null;
  return {selection,formula,auras};
}
function test(s,scene,id,formula,cover,die){
  const {save:{ability:key,half},dc}=formula;
  return {id,...Circle.save(s,scene,id,{key,dc,cover,magical:true,half,causes:[]},die)};
}
function roll(formula,die){
  const {type,count,sides}=formula.damage;
  return {type,...dice(die,sides,count)};
}
function deal(s,scene,event,part,die){
  if(!event.negated)damage(s,event,part,{savedHalf:event.save.passes,auraScene:scene},die);
}
function free(u){
  const owners=[u.heldBy,u.wornBy,u.carriedBy];
  check(owners.every(x=>x===null||valid(x)));
  return !owners.some(Boolean);
}
function objects(s,scene,a,cells,origin){
  check(a.objectsReviewed===true);
  for(const e of scene.entities)if(e.kind==='object'&&has(cells,e.position)){
    const u=subject(s,e.id);
    check(u.kind==='object'&&u.place===a.place&&same(e.position,u.position));
  }
  const ids=[];
  for(const [id,u] of Object.entries(s.units)){
    if(u.place!==a.place||u.kind!=='object'||u.destroyed||!has(cells,u.position)||!free(u))continue;
    check((u.width??1)===1&&(u.heightCells??1)===1);
    const line=scene.ray(origin,u.position,id);
    check(typeof line?.clear==='boolean');
    if(line.clear)ids.push(id);
  }
  return ids;
}
function fuel(s,scene,a,cells,origin){
  return objects(s,scene,a,cells,origin).filter(id=>{
    const u=s.units[id];
    check(typeof u.flammable==='boolean'&&(!u.flammable||typeof u.burning==='boolean'));
    return ignite({...u});
  });
}
function light(s,ids){
  for(const id of ids)check(ignite(s.units[id]));
  return ids;
}
module.exports={check,integer,effect,prepare,test,roll,deal,free,objects,fuel,light};
