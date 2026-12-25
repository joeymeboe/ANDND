'use strict';
// The registry is assembled only from literal desktop imports. Never load a
// module from a catalog, a host request, an actor's picks or a save file.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,object,name,level,strings,unique,plain,keyOf,key,token,row}=require('./validate.cjs');
const {build,denial}=require('./templates.cjs');
const spells=require('./spells.cjs');

function collect(branches){
  check(Array.isArray(branches)&&branches.length,'empty registry');
  const expected=new Map(),records=new Map(),adapters=new Map(),gaps=[];
  // Collect the independent source lists before invoking any compiler.
  for(const branch of branches){
    const list=branch.inventory();
    check(Array.isArray(list)&&list.length>0,'empty inventory');
    for(const item of list){
      const k=row(item,true);
      check(!expected.has(k),'duplicate inventory key '+k);
      expected.set(k,{branch,source:structuredClone(item.source)});
    }
  }
  for(const branch of branches){
    const compiled=branch.compile();
    check(Array.isArray(compiled)&&object(branch.bindings),'invalid branch exports');
    for(const [id,handler] of Object.entries(branch.bindings)){
      check(name(id)&&typeof handler==='function'&&!adapters.has(id),'bad or duplicate binding '+id);
      adapters.set(id,{branch,handler});
    }
    check(strings(branch.gaps??[]),'invalid coverage note');
    gaps.push(...(branch.gaps??[]));
    for(const item of compiled){
      const k=row(item);
      check(!records.has(k),'duplicate definition '+k);
      const source=expected.get(k);
      check(source?.branch===branch&&equal(source.source,item.source),'unmatched source '+k);
      records.set(k,structuredClone(item));
    }
  }
  for(const k of expected.keys())check(records.has(k),'missing definition '+k);
  const rows=[...records.keys()].sort().map(k=>records.get(k));
  return {expected,adapters,records,rows,gaps};
}
function bind({expected,adapters,records,rows,gaps}){
  const registry=new Map();
  for(const r of rows){
    const k=token(r),chain=[],seen=new Set();
    let current=r;
    while(current){
      const id=token(current);
      check(!seen.has(id),'cyclic parent for '+k);
      seen.add(id);
      if(r.route!=='held')check(current.route!=='held','held parent of '+k);
      chain.push(current);
      if(current.parent===null)break;
      current=records.get(token({...current,id:current.parent}));
      check(current,'missing parent of '+k);
    }
    for(const p of r.refs)spells.resolve(r.kind,p);
    let run;
    if(r.route==='template')run=build(r);
    else if(r.route!=='held'){
      const adapter=adapters.get(r.handler);
      check(adapter&&adapter.branch===expected.get(k).branch,'unknown handler for '+k);
      run=adapter.handler;
    }
    registry.set(k,{r,chain,run});
  }

  function evaluate(request,authority,input={}){
    let entry;
    try{
      plain(request);
      entry=registry.get(key(request));
      if(!entry)return denial('Unknown rule or revision');
      plain(authority);plain(input);
    }catch{return denial('Invalid preview data')}
    const {r,chain,run}=entry;
    if(!run)return {...denial('Held'),reasons:[...r.holds]};
    if(!object(authority)||!object(input))return denial('Expected context and picks');
    const c=structuredClone(authority),picks=structuredClone(input);
    if(!['hero','ally'].includes(c.actor)||c.seat!==c.actor)return denial('Wrong actor or seat');
    if(!level(c.level)||c.pin!==r.revision)return denial('Wrong level or rule pin');
    if(!strings(c.approved)||chain.some(t=>!c.approved.includes(t.source.digest)))
      return denial('Source not approved');
    if(!name(c.acquisition)||!strings(c.spent)||!unique(c.spent)||c.spent.includes(c.acquisition))
      return denial('Missing or reused acquisition');
    for(const t of chain){
      if(c.level<(t.data.minLevel??1)||t.data.heldLevels?.includes(c.level)||t.data.levels&&!t.data.levels.includes(c.level))
        return denial('Unavailable at this level');
    }
    const provider=keyOf(r),{actor,acquisition}=c;
    let result;
    try{
      result=run({row:structuredClone(r),context:c,picks});
      plain(result);
    }catch{return denial('Reader rejected this preview')}
    if(!object(result)||typeof result.eligible!=='boolean'||!Array.isArray(result.options)||
      !Array.isArray(result.grants)||!strings(result.reasons))return denial('Invalid reader result');
    const {eligible,options,grants:effects,reasons}=structuredClone(result);
    if(!eligible)return {eligible,options,grants:[],reasons:reasons.length?reasons:['Unavailable']};
    if(reasons.length)return denial('Inconsistent reader result');
    const grants=[];
    for(const effect of effects){
      if(!object(effect)||!Object.keys(effect).length||effect.actor!==undefined&&effect.actor!==actor)
        return denial('Invalid effect or owner');
      if(grants.some(g=>equal(g.effect,effect)))return denial('Duplicate grant');
      grants.push({provider,actor,acquisition,effect});
    }
    return {eligible,options,grants,reasons};
  }
  // Callers may sort, edit or serialize their catalog copy. The lookup and
  // original approved input never depend on those exposed objects.
  return Object.freeze({rows:structuredClone(rows),gaps:[...gaps],evaluate});
}
function create(branches){return bind(collect(branches))}
module.exports={create,collect,bind};
