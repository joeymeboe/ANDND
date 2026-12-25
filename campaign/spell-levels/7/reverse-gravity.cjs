'use strict';
// PHB 272. Vertical columns are a private site survey, never client
// destinations. Distinct columns have no order-dependent collisions.
const {agent,unit,coords,World,Conditions,check,integer,key,distance,save}=require('../../dm-spell-agents.cjs');
const {land}=require('../../spell-world/space.cjs');
const Falling=require('../../spell-world/falling.cjs');
const {airborne}=require('../3/fly.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='reverse-gravity',aim={kind:'point',range:100,sight:false,
  area:{shape:'cylinder',size:50,height:100,kind:'either'}};
const live=(s,r)=>r.spell===id&&!r.suppressed&&Conditions.inTime(s,r);
const sameColumn=(a,b)=>a.q===b.q&&a.r===b.r;
const flying=(s,k)=>airborne(s,k)||['investiture-of-wind','draconic-transformation','gaseous-form']
  .some(spell=>Conditions.active(s,k,spell));
function measure(s,q,scene,a,map){
  const {place,columns}=a;
  check(!q.targets.length&&a.surveyed===true&&Array.isArray(columns)&&!s.effects.some(r=>r.spell===id&&
      r.place===place&&Conditions.inTime(s,r)&&r.caster!==q.actor));
  const {point:center,result}=World.bind(scene,q.actor,aim,[],a.center);
  const mask=new Set(result.cells.map(key));
  // Never omit a hidden occupant. Independently represented carried
  // equipment and multiple bodies in a vertical path need a joint survey.
  const occupants=Object.entries(s.units).filter(([,u])=>u.place===place&&mask.has(key(u.position)));
  check(occupants.length===result.ids.length&&columns.length===occupants.length&&
    occupants.every(([k])=>result.ids.includes(k)));
  const paths=result.ids.map((k,i)=>{
    const u=unit(s,scene,place,k),r=columns[i],from=coords(map.position(u.position)),object=u.kind==='object';
    check(r.id===k&&(u.width??1)===1&&!u.heldBy&&!u.wornBy&&!u.carriedBy);
    if(r.mode==='anchored')return {id:k,from,anchored:true};
    check((r.mode==='free'||r.mode==='grab')&&!u.anchored&&!flying(s,k)&&typeof r.ceiling==='boolean');
    const top=coords(map.position(r.top)),floor=coords(map.position(r.floor));
    check(sameColumn(from,top)&&sameColumn(from,floor)&&floor.z<=from.z&&top.z>from.z&&
      (r.ceiling?top.z<=center.z+20:top.z===center.z+20));
    check(!Object.values(s.units).some(v=>v!==u&&v.place===place&&sameColumn(v.position,from)&&
      (v.position.z??0)>=floor.z&&(v.position.z??0)<=top.z));
    const path={id:k,from,top,floor,object,ceiling:r.ceiling};
    if(r.mode==='grab'){
      const grip=coords(map.position(r.grip));
      check(!object&&r.fixed===true&&r.reachable===true&&integer(u.saves?.dex)&&
        distance(from,grip)<=5&&scene.ray(from,grip)?.clear===true);
      Object.assign(path,{grip,cover:result.cover[i]});
    }
    return path;
  });
  const lifts=paths.filter(p=>!p.anchored);
  if(lifts.length)check(land(s,s.revision,place,lifts.map(p=>({id:p.id,position:p.top}))).arrived);
  return {center,paths};
}
function queue(s,r,p,up){
  const from=up?p.from:p.top,landing=up?p.top:p.floor;
  check(land(s,s.revision,r.place,[{id:p.id,position:landing}]).arrived);
  const event={id:'gravity-'+r.instance+'-'+(up?'up':'down')+'-'+p.id,actor:p.id,
    from,landing,feet:distance(from,landing),gravity:r.instance};
  if(p.object){
    // Object integrity is a host ruling. Never assign creature damage,
    // death saves or the prone condition to a loose object.
    s.units[p.id].position={...landing};
    (s.lastGravityObjects??=[]).push(event);
  }else (s.pendingFall??=[]).push(event);
}
function apply(s,scene,r,{center,paths},draw){
  Object.assign(r,{center,lifted:[]});
  s.effects.push(r);
  // Evaluate all grips against the original positions before anyone rises.
  const events=paths.map(p=>{
    const roll=p.grip?save(s,scene,p.id,'dex',r.dc,p.cover,draw):null;
    return {id:p.id,save:roll,lifted:!p.anchored&&!roll?.passes};
  });
  for(const [i,p] of paths.entries())if(events[i].lifted){
    r.lifted.push(p);
    if(p.ceiling)queue(s,r,p,true);
    else s.units[p.id].position={...p.top};
  }
  return events;
}
// Links.reconcile calls this on focus loss, suppression or expiry. A paid
// escape, new support or a different flight source can prevent the fall.
function reconcile(before,after){
  let out=after;
  for(const r of before.effects){
    if(!live(before,r)||after.effects.some(t=>live(after,t)&&t.instance===r.instance&&t.caster===r.caster))continue;
    for(const p of r.lifted){
      const u=out.units[p.id];
      if(!u||u.place!==r.place||flying(out,p.id)||u.anchored)continue;
      const rising=out.pendingFall?.some(e=>e.actor===p.id&&e.gravity===r.instance&&key(e.landing)===key(p.top));
      if(!rising&&key(u.position)!==key(p.top))continue;
      if(out===after)out=structuredClone(after);
      queue(out,r,p,false);
    }
  }
  return out;
}
// The host must recheck the measured support and close fall reactions.
// An impact can end this very spell and queue a return to the floor.
function settle(s,revision,floor,closed,draw){
  check(s.pendingFall?.[0]?.gravity&&s.revision===revision);
  return Links.reconcile(s,Falling.settle(s,revision,floor,closed,draw));
}
module.exports=Object.freeze({...agent({id,level:7,range:100,material:'lodestone-and-iron-filings',
  measure,apply}),reconcile,settle});
