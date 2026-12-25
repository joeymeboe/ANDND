'use strict';
// One cast, one damage roll. Freeze all victims and paths before resolving
// any damage. The reviewed host knows footprints and wave direction.
const {check,subject}=require('./host.cjs');
const {bind}=require('../spell-world/targets.cjs');
const {key,distance,graph}=require('../spell-world/geometry.cjs');
const {restricted}=require('../spell-world/space.cjs');
const {step}=require('../spell-world/movement.cjs');
const {dice}=require('../spell-engine/rolls.cjs');
const {simultaneous}=require('../spell-engine/attacks.cjs');
const circle=require('../spell-levels/5/circle-of-power.cjs');
const {immunities,list}=require('../spell-engine/conditions.cjs');
const same=(a,b)=>key(a)===key(b);
function measured(s,q,scene,a){
  const from=s.units[q.actor].position;
  check(a.complete===true&&!q.targets.length&&scene.id===a.place&&
    scene.cells.some(p=>same(p,from))&&Number.isSafeInteger(s.turnNo));
  for(const [k,u] of Object.entries(s.units)){
    if(u.place!==a.place||u.dead||u.kind==='object')continue;
    check((u.width??1)===1&&scene.entities.some(r=>r.id===k&&same(u.position,r.position)));
  }
  return from;
}
function directed(s,q,scene,a,shape,size){
  const origin=measured(s,q,scene,a);
  check(typeof a.includeOrigin==='boolean');
  const area={shape,size,direction:a.direction,kind:'either',includeOrigin:a.includeOrigin};
  return bind(scene,q.actor,{kind:'point',range:0,sight:false,area},[],origin).result.cells;
}
function victims(s,scene,a,origin,cells,ability){
  const ids=[];
  for(const [id,u] of Object.entries(s.units)){
    if(u.place!==a.place||u.dead||u.kind==='object'||!cells.some(p=>same(p,u.position)))continue;
    const ray=scene.ray(origin,u.position,id);
    check(typeof ray?.clear==='boolean');
    if(!ray.clear)continue;
    check(Number.isSafeInteger(u.saves?.[ability])&&[0,2,5].includes(ray.cover??0));
    ids.push({id,cover:ray.cover??0});
  }
  return ids;
}
function hit(s,c,ids,ability,type,count,sides,dc,draw,scene,prone=false){
  const part=ids.length?{type,...dice(draw,sides,count)}:null;
  const scored=ids.map(({id,cover,secondary})=>{
    const {save,negated}=circle.save(s,scene,id,{key:ability,dc,cover,magical:true,half:!secondary,causes:[]},draw);
    return {id,save,negated:negated||!!secondary&&save.passes};
  });
  simultaneous(s,scored,part,scene,draw);
  return scored.map(({id,save:test,negated,...rest})=>{
    const u=s.units[id];
    if(prone&&!test.passes&&!u.dead&&!immunities(s,id).has('prone')&&!list(s,id).some(c=>c.kind==='prone'))
      (u.conditions??=[]).push({kind:'prone',id:'wave-'+c.instance+'-'+id});
    return {id,test,...rest,...(negated?{negated:true}:{})};
  });
}
function lane(s,a,k,distanceTo,steps,sign){
  const u=subject(s,k),path=a.paths?.[k];
  check(Array.isArray(path)&&path.length<=steps&&a.pathsReviewed===true);
  const g=graph(restricted(s,a.place));
  let prev=u.position;
  for(const p of path){
    check(g.edge(prev,p)?.feet===5&&distanceTo(p)-distanceTo(prev)===sign*5);
    prev=p;
  }
  // The author must supply the entire measurable ray. A shorter path must
  // end at its destination or at an attested impassable boundary.
  check(path.length===steps||distanceTo(prev)===0||a.stops?.includes(k));
  return path;
}
function force(s,plan,events){
  const changed=[];
  for(const {id,path,object} of plan.moves){
    if(!object&&!events.some(x=>x.id===id&&!x.test.passes))continue;
    const u=s.units[id];
    if(u.dead||!path.length)continue;
    const before={...u.position};
    const staged=step(s,restricted(s,u.place),{revision:s.revision,kind:'forced',subject:id,path,feet:path.length*5});
    check(staged.events.every(e=>e.reason==='stopped'));
    u.position=staged.world.units[id].position;
    if(s.shelters)s.shelters=staged.world.shelters;
    changed.push({id,before,after:{...u.position}});
  }
  return changed;
}
function laneReady(s,a){
  // A simultaneous effect that would pause for a crossing needs the host
  // interrupt reader. Do not consume a spell while that branch is unknown.
  check(!s.pendingContacts&&!s.spellPath&&!s.pendingFall&&!s.stride&&a.orderReviewed===true&&
    !Object.values(s.areas??{}).some(x=>(!x.place||x.place===a.place)&&(x.onEntry||x.movable))&&
    !s.effects.some(x=>x.surface?.place===a.place||x.spell==='antilife-shell'));
}
module.exports={measured,directed,victims,hit,lane,laneReady,force};
