'use strict';
// XGE 150. The selected object is the only public target. The host supplies
// a complete straight trajectory. A successful save lets it continue.
const {check,integer,prepare,free,test,deal,roll}=require('./world-common.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {same,has,point}=require('../../spell-world/surfaces.cjs');
const {blocked}=require('../../spell-world/space.cjs');
const {damage}=require('../../spell-engine/rolls.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {active}=require('../../spell-engine/conditions.cjs');
const {projection}=require('../../spell-levels/2/enlarge-reduce.cjs');

function simple(u){
  check(u.simpleDamage===true&&integer(u.hp)&&u.hp>0&&integer(u.maxHp)&&u.hp<=u.maxHp&&
    (u.width??1)===1&&(u.heightCells??1)===1&&!u.destroyed);
}
function inspect(d,s,q,scene,a){
  const [id]=q.targets,o=s.units[id];
  check(q.targets.length===1&&o.kind==='object'&&a.complete===true&&a.objectsReviewed===true&&
    a.trajectoryReviewed===true&&a.groundReviewed===true&&a.contactFree===true&&
    o.occupies===false&&free(o)&&o.secured===false&&!active(s,id,'immovable-object')&&
    Array.isArray(a.path)&&a.path.length>=1&&a.path.length*5<=d.flight);
  const weight=projection(s,id)?.weightLb??o.weightLb;
  check(Number.isFinite(weight)&&weight>=1&&weight<=5*q.rank);
  simple(o);
  const aim=bind(scene,q.actor,{kind:'object',range:60,sight:false},[id]);
  check(same(aim.positions[0],s.units[q.actor].position)&&same(aim.positions[1],o.position));
  const from=point(o.position),start=point(a.path[0]);
  check(distance(from,start)===5&&from.z===start.z);
  const encounters=[],rows=[];
  let prev=from,solid=false;
  for(const [i,cell] of a.path.entries()){
    const to=point(cell);
    check(!solid&&['q','r','z'].every(k=>to[k]-from[k]===(i+1)*(start[k]-from[k]))&&
      has(scene.cells,to)&&has(s.places[a.place].cells,to)&&!blocked(s,a.place,prev,to,'ray'));
    const ray=scene.ray(prev,to);
    check(ray?.clear===true);
    const at=Object.entries(s.units).filter(([k,u])=>k!==id&&u.place===a.place&&!u.dead&&!u.destroyed&&same(u.position,to));
    for(const e of scene.entities)if(same(e.position,to)&&!e.dead&&!e.destroyed)
      check(at.some(([k])=>k===e.id));
    const candidates=at.filter(([,u])=>{
      check((u.width??1)===1&&(u.heightCells??1)===1);
      if(u.kind!=='object')return true;
      if(!free(u))return false;
      check(typeof u.solid==='boolean');
      return u.solid;
    });
    check(candidates.length<=1);
    if(candidates.length){
      const [[k,u]]=candidates;
      solid=u.kind==='object';
      if(solid)simple(u);
      else{
        const line=scene.ray(from,to,k);
        check(line?.clear===true&&[0,2,5].includes(line.cover));
        rows.push({id:k,cover:line.cover});
      }
      encounters.push({id:k,solid,to,cover:solid?0:rows.at(-1).cover});
    }
    prev=to;
  }
  // A solid, nondamageable wall can stop the flight at the last clear cell.
  // A destructible obstacle must instead be a ledger object in the path.
  if(a.wall){
    const wall=point(a.wall);
    check(!solid&&a.indestructible===true&&a.path.length<18&&has(scene.cells,wall)&&
      ['q','r','z'].every(k=>wall[k]-prev[k]===start[k]-from[k])&&
      (blocked(s,a.place,prev,wall,'ray')||scene.ray(prev,wall)?.clear===false));
  }
  return {...prepare(s,q,scene,d,rows),id,weight,encounters,end:prev,wall:!!a.wall};
}
function objectDamage(s,id,part){
  const u=s.units[id],delta=damage(u,[part]);
  Object.assign(u,{hp:delta.afterHP,temp:delta.afterTemp});
  if(!u.hp)u.destroyed=true;
  return {id,delta};
}
function apply(s,{id,encounters,formula,end,wall},dc,die,scene){
  const events=[];
  let impact,to=end;
  for(const row of encounters){
    const event=row.solid?{id:row.id,object:true}:test(s,scene,row.id,{...formula,dc},row.cover,die);
    events.push(event);
    if(event.save?.passes)continue;
    impact=event;to=row.to;break;
  }
  s.units[id].position={...to};
  if(impact||wall){
    const part=roll(formula,die);
    if(impact?.object)Object.assign(impact,objectDamage(s,impact.id,part));
    else if(impact)deal(s,scene,impact,part,die);
    events.push(objectDamage(s,id,part));
  }
  return {events,landed:to};
}
module.exports={inspect,apply};
