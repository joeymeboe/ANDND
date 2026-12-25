'use strict';
// XGE p. 168. Only the reviewed offer contains the destination and load.
// A passenger without a landing stays behind and is exposed to the burst.
const {instant}=require('../../spell-rulings/instant.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {measured,empty,placeAll}=require('../../spell-world/relocation.cjs');
const {hit}=require('../../spell-rulings/bursts.cjs');
const id='thunder-step',level=3;
function inspect(s,q,scene,a){
  const u=s.units[q.actor],place=u.place,from=u.position,to=a.destination;
  check(a.complete===true&&a.supported===true&&a.load?.[q.actor]===true&&
    q.targets.length<=1&&scene.id===place&&empty(s,place,to)&&
    (u.width??1)===1&&!s.pendingContacts&&!s.spellPath);
  measured(s,place,to);
  const pick=bind(scene,q.actor,{kind:'point',range:90,sight:true},[],to);
  check(key(pick.positions[0])===key(from));
  const arrivals=[{id:q.actor,position:to}];
  if(q.targets.length){
    const [k]=q.targets,v=subject(s,k);
    check(k!==q.actor&&a.load[k]===true&&v.willing===true&&a.noLarger===true&&
      !v.dead&&v.kind!=='object'&&(v.width??1)===1&&distance(from,v.position)<=5);
    bind(scene,q.actor,{kind:'creature',range:5,sight:false},[k]);
    check(Array.isArray(a.spaces)&&a.spacesReviewed===true);
    for(const p of a.spaces){
      measured(s,place,p);check(distance(to,p)===5&&scene.ray(to,p)?.clear===true);
    }
    const position=a.spaces.find(p=>empty(s,place,p));
    if(position)arrivals.push({id:k,position});
  }
  const moves=new Set(arrivals.map(a=>a.id));
  // This profile has no unresolved arrival contacts or moving masks.
  check(!Object.values(s.areas??{}).some(x=>x.movable&&moves.has(x.source?.caster)||
    ((!x.place||x.place===place)&&(x.barrier||x.onEntry)&&
      x.cells.some(p=>arrivals.some(a=>key(p)===key(a.position)))))&&
    !Object.values(s.shelters??{}).some(x=>x.place===place)&&
    !s.effects.some(e=>e.surface?.place===place));
  const ids=[];
  for(const [k,v] of Object.entries(s.units)){
    if(v.place!==place||v.dead||v.kind==='object'||moves.has(k)||distance(from,v.position)>10)continue;
    if(!scene.ray(from,v.position,k)?.clear)continue;
    check(Number.isSafeInteger(v.saves?.con)&&(v.width??1)===1);
    ids.push(k);
  }
  const gear=Object.entries(s.units).filter(([,v])=>v.kind==='object'&&moves.has(v.carriedBy??v.wornBy))
    .map(([k,v])=>{check(v.occupies===false&&v.place===place);return [k,v.carriedBy??v.wornBy]});
  return {ids,arrivals,from,place,gear};
}
function apply(s,c,plan,dc,draw,scene){
  const moved=placeAll(s,plan.place,plan.arrivals);
  s.units=moved.units;
  for(const [item,k] of plan.gear)s.units[item].position={...s.units[k].position};
  // The origin has already been vacated when the boom occurs.
  const movedScene={...scene,entities:scene.entities.map(e=>({...e,position:s.units[e.id].position}))};
  const events=hit(s,c,plan.ids.map(id=>({id,cover:0})),'con','thunder',c.rank,10,dc,draw,movedScene);
  return {events,arrivals:plan.arrivals,sound:{feet:300,point:plan.from,place:plan.place}};
}
const handler=lookup=>instant({id,level,components:'V',range:90,save:true,inspect,apply},lookup);
module.exports=Object.freeze({id,level,handler});
