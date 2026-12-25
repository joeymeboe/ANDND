'use strict';
const {validate}=require('../../authoring/schema/indicators.cjs');
const {fit,compare,conflict,walls}=require('./fit.cjs');

function fail(id,reason,conflicts=[]) {
  return Object.assign(new Error('Placement refused for '+id+' ('+reason+')'),{id,reason,conflicts});
}
const floor={parent:null,allow:()=>true,base:()=>0,layer:()=>'floor',accept:()=>true};
function solve(file,context,catalog,mask,options={}) {
  const {objects}=validate(file,context);
  const {width,depth}=context.outline;
  let budget=options.limit??500000;
  const tick=id=>{if(--budget<0)throw fail(id,'search-limit');};
  const env={catalog,mask,boundary:walls(context.outline),style:options.style,
    mid:[width/2,depth/2],ceiling:options.ceiling??18,tick};
  const order=(a,b)=>compare(a.id,b.id);
  const parent=m=>options.parent?.(m)??m.support?.parent??null;
  const placed=new Map(), omissions=[], roots=new Map();
  const dependents=new Set(objects.map(parent));
  const attached=new WeakMap();
  function proposals(m) {
    const id=parent(m);
    if(id&&!placed.has(id)) return {poses:[],reasons:['missing-parent']};
    const owner=placed.get(id);
    if(owner&&!attached.has(owner))attached.set(owner,new Map());
    const cache=owner?attached.get(owner):roots;
    if(cache.has(m.id))return cache.get(m.id);
    const mount=options.mount?options.mount(m,placed.get(id),env):
      m.support==='floor'?floor:null;
    // Only the already fitted base may supply an interaction edge.
    const base=m.action && m.support?.surface==='top' && owner?.layer==='floor' ? owner : null;
    const candidates=mount?fit(m,env,{...floor,...mount,parent:id,basePose:base}):{poses:[],reasons:['unsupported']};
    cache.set(m.id,candidates);
    return candidates;
  }
  // Freeze earlier visibility tiers. A secret can never displace visible
  // furniture. Required conflicts stop the build instead of moving it.
  function arrange(pending) {
    if(!pending.length) return null;
    const ready=pending.filter(m=>!parent(m)||placed.has(parent(m))||!pending.some(p=>p.id===parent(m)));
    if(!ready.length) throw fail(pending[0].id,'parent-cycle');
    // Recount *remaining* poses after each commitment. A large region can
    // become the most constrained one as soon as a neighbour is placed.
    const fixed=[...placed.values()];
    const viable=ready.map(m=>{
      const {poses:all,reasons}=proposals(m), collisions=new Set();
      const poses=all.filter(p=>{
        const obstacle=fixed.find(q=>conflict(p,q));
        if(obstacle)collisions.add(obstacle.id);
        return !obstacle;
      });
      // Four turns of a square seat with no approach space are one
      // location. Retain orientation choices that affect child supports.
      const occupied=new Set(),unique=[];
      for(const p of poses) {
        const key=[p.rect,p.access,p.layer,p.at[2],p.height].join('|');
        if(!occupied.has(key)||dependents.has(m.id))unique.push(p);
        occupied.add(key);
      }
      return {m,poses:unique,reasons,collisions,count:occupied.size};
    }).sort((a,b)=>a.count-b.count || order(a.m,b.m));
    const {m,poses,reasons,collisions}=viable[0];
    const rest=pending.filter(o=>o!==m);
    let rejected;
    for(const pose of poses) {
      tick(m.id);
      placed.set(m.id,pose);
      rejected=arrange(rest);
      if(!rejected)return null;
      placed.delete(m.id);
    }
    const error=rejected??fail(m.id,collisions.size?'overlap':reasons.join('/')||'rotation',[...collisions].sort());
    if(m.required) return error;
    omissions.push({id:m.id,reason:error.reason,conflicts:error.conflicts});
    return arrange(rest);
  }
  for(const visibility of ['when-visible','when-revealed'])for(const required of [true,false]){
    const error=arrange(objects.filter(m=>m.visibility===visibility && m.required===required));
    if(error)throw error;
  }
  return {placements:[...placed.values()].sort(order),omissions:omissions.sort(order)};
}
module.exports={solve,fail};
