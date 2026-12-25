'use strict';
// Validate the data again at the trust boundary, even for a correctly re-pinned pack.
const slug=s=>typeof s==='string'&&/^[a-z][a-z0-9_-]{0,63}$/.test(s)&&!Object.hasOwn(Object.prototype,s);
const readable=s=>typeof s==='string'&&s.trim().length>0&&!/[\x00-\x1f]/.test(s);
const between=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const walkable=(area,xy)=>Array.isArray(xy)&&xy.length===2&&xy.every(Number.isSafeInteger)&&area?.grid?.[xy[1]]?.[xy[0]]==='.';
function problem(path,reason){
  throw Object.assign(Error(path+' — '+reason),{holds:[{path,reason}]});
}
function fields(obj,path,allowed){
  if(!obj||typeof obj!=='object'||Array.isArray(obj))problem(path,'record required');
  const extra=Object.keys(obj).find(k=>!allowed.split(' ').includes(k));
  if(extra!==undefined)problem(path+'.'+extra,'unsupported field');
}
function validate(p){
  fields(p,'pack','version id title revision start areas links items npcs events encounters objective sources rules milestones'+(p?.version===2?' gameplay':''));
  let rules;
  if(p.version===2&&!Object.hasOwn(p,'rules'))problem('rules','version 2 requires rules');
  if(Object.hasOwn(p,'rules')){
    fields(p.rules,'rules',p.version===2?'facts events actors':'facts events');
    const names=Object.keys(p.rules.facts??{});
    if(names.some(k=>!slug(k)||k==='awarded'||k==='prototype'))problem('rules.facts','unsafe or reserved fact ID');
    try{
      rules=p.version===2
        ?require('./gameplay67.cjs').validateGameplay(p,{fields,problem,slug,readable,between})
        :require('../consequences/core.cjs').compile(p.rules);
      rules.create();
    }catch(e){if(e.holds)throw e;problem('rules',e.message)}
  }
  if(![1,2].includes(p.version)||!slug(p.id)||!readable(p.title))problem('Adventure','expected version 1 or 2, slug and title');
  const lists=['items','npcs','events','encounters','links'];
  for(const k of [...lists,'sources','areas'])if(!Array.isArray(p[k]))problem(k,'expected array');
  const sources=new Set();
  for(const s of p.sources){
    fields(s,'sources','id sha256');
    if(!slug(s.id)||sources.has(s.id)||!(/^[0-9a-f]{64}$/.test(s.sha256)))problem('sources','bad source pin or duplicate ID');
    sources.add(s.id);
  }
  const ids=new Set(),areas=new Map(),facts=new Set(),all=[];
  function record(o,path,keys){
    fields(o,path,'id name source '+keys);
    if(!slug(o.id)||ids.has(o.id))problem(path,'unsafe or duplicate ID');
    ids.add(o.id);
    if(!readable(o.name))problem(path,'name required');
    if(!readable(o.source)||!/^\w+:[1-9]\d*$/.test(o.source)||!sources.has(o.source.split(':')[0]))problem(path,'unknown source or missing line');
    if(keys.includes('text')&&!readable(o.text))problem(path,'text required');
  }
  for(const [i,a] of p.areas.entries()){
    const path='areas.'+i;
    record(a,path,'spawn grid text');
    if(!Array.isArray(a.grid)||!a.grid.length||a.grid.some(r=>typeof r!=='string'||!/^[.#]+$/.test(r)||r.length!==a.grid[0].length))
      problem(a.source,'expected rectangular . # grid for '+a.id);
    if(!walkable(a,a.spawn))problem(a.source,'blocked or invalid spawn in '+a.id);
    areas.set(a.id,a);
  }
  if(!areas.has(p.start))problem('Start','unknown start area');
  for(const k of [...lists,'objective']){
    const extra={items:'area',npcs:'area text',events:'area text',encounters:'area text foe',links:'from to arrival',objective:'area'};
    for(const [i,o] of (k==='objective'?[p.objective]:p[k]).entries()){
      const path=k+'.'+i;
      record(o,path,'at cost requires when effects '+extra[k]);
      if(Object.hasOwn(o,'when')||Object.hasOwn(o,'effects')){
        if(!rules)problem(o.source,'declare rules before using conditions or effects');
        try{
          if(Object.hasOwn(o,'when'))rules.checkCondition(o.when);
          if(Object.hasOwn(o,'effects'))rules.checkEffects(o.effects);
        }catch(e){problem(o.source,'invalid consequence in '+o.id+' — '+e.message)}
      }
      if(!between(o.cost,0,86400)||!Array.isArray(o.requires)||new Set(o.requires).size!==o.requires.length)
        problem(o.source,'invalid cost or prerequisites');
      if(!walkable(areas.get(k==='links'?o.from:o.area),o.at))problem(o.source,'unknown area or blocked location for '+o.id);
      if(k==='links'){
        if(!walkable(areas.get(o.to),o.arrival))problem(o.source,'unknown destination or blocked arrival for '+o.id);
      }else if(k==='objective'){
        if(o.id!=='goal')problem(o.source,'goal ID required');
      }else facts.add(o.id);
      if(k==='encounters'){
        const f=o.foe;
        fields(f,path+'.foe','name hp ac attack damage');
        if(!readable(f.name)||!between(f.hp,1,5000)||!between(f.ac,1,40)||!between(f.attack,-20,40)||
           typeof f.damage!=='string'||!/^([1-9]|1[0-9]|20)d(4|6|8|10|12|20)([+-][0-9]{1,2})?$/.test(f.damage))
          problem(o.source,'invalid foe for '+o.id);
      }
      all.push(o);
    }
  }
  for(const o of all)for(const id of o.requires)if(!facts.has(id))problem(o.source,'unknown prerequisite '+id);
  // An optional source-pinned milestone identifies a successful action.
  // Its ordered entries are the remaining levels through the shared L5 cap.
  if(Object.hasOwn(p,'milestones')){
    const m=p.milestones;
    if(!Array.isArray(m)||!between(m.length,1,4))problem('milestones','expected one to four earned levels');
    const seen=new Set();
    for(const [i,row] of m.entries()){
      fields(row,'milestones.'+i,'after level source');
      if(!facts.has(row.after)||seen.has(row.after)||row.level!==6-m.length+i||
        !readable(row.source)||!/^\w+:[1-9]\d*$/.test(row.source)||!sources.has(row.source.split(':')[0]))
        problem('milestones.'+i,'expected a distinct success, consecutive level through 5 and source line');
      seen.add(row.after);
    }
  }
  // Search actual states. Union of reachable facts would let a one-way fork combine exclusive pickups.
  const components=new Map();
  function component(id,point){
    const key=xy=>id+':'+xy;
    const start=key(point);
    if(!components.has(start)){
      const queue=[point];
      components.set(start,start);
      for(const [x,y] of queue)for(const xy of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]){
        if(walkable(areas.get(id),xy)&&!components.has(key(xy))){
          components.set(key(xy),start);queue.push(xy);
        }
      }
    }
    return components.get(start);
  }
  const visited=new Set(),seen=new Set(),queue=[[component(p.start,areas.get(p.start).spawn),new Set()]];
  const actions=all.filter(o=>!o.from);
  // Only prerequisites can distinguish future routes. Keep complete branch
  // histories and individual seen checks, but merge equivalent search keys.
  const prerequisites=new Set(all.flatMap(o=>o.requires));
  for(const [here,done] of queue){
    const enabled=o=>component(o.area||o.from,o.at)===here&&o.requires.every(id=>done.has(id));
    let before;
    do{
      before=done.size;
      for(const o of actions)if(enabled(o)){done.add(o.id);seen.add(o.id)}
    }while(done.size!==before);
    const state=[here,...[...done].filter(id=>prerequisites.has(id)).sort()].join('/');
    if(visited.has(state))continue;
    visited.add(state);
    for(const link of p.links)if(enabled(link)){
      seen.add(link.id);
      queue.push([component(link.to,link.arrival),new Set(done)]);
      if(queue.length>50000)problem('links','reachability search budget exhausted');
    }
    if(seen.size===all.length)break;
  }
  for(const o of all)if(!seen.has(o.id))problem(o.source,'unreachable or circular requirement for '+o.id);
  for(const a of p.areas)if(a.id!==p.start&&!p.links.some(l=>l.to===a.id))problem(a.source,'unreachable area '+a.id);
}
module.exports={validate,problem};
