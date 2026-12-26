'use strict';
const {verify,sha}=require('../compiler64/verify.cjs');
const canonical=JSON.stringify;
// Verified authoring inputs can be inspected without granting execution.
function inventoryOf(input){
  const p=verify(input);
  const rows=[...p.items,...p.npcs,...p.events,...p.encounters,...p.links,p.objective];
  const gates=Object.fromEntries(rows.map(r=>[r.id,r.requires]));
  const when=p.objective.when;
  let conditions=when?.any??[when??true];
  // A goal reached by writing a non-sentinel string can encode multiple
  // endings under one action. Enumerate authored values without inventing IDs.
  const sentinel=when?.not;
  if(sentinel?.fact&&typeof sentinel.eq==='string'){
    const fact=sentinel.fact,values=new Set([p.rules.facts[fact]]);
    for(const row of [...rows,...(p.gameplay?.actions??[]),...Object.values(p.rules.events??{})])
      for(const e of [...(row.effects??[]),...(row.failure??[])])
        if(e.fact===fact&&typeof e.value==='string')values.add(e.value);
    values.delete(sentinel.eq);
    if(values.size)conditions=[...values].map(eq=>({fact,eq}));
  }
  const endings=conditions.map((_,i)=>conditions.length===1?'goal':'goal.'+(i+1));
  return {areas:p.areas.map(r=>r.id),actions:rows.map(r=>r.id),gates,
    triggers:Object.keys(p.rules?.events??{}),endings,conditions};
}
function draftReview(pack){
  return {
    authoring:{id:pack.id,revision:pack.revision,layer:'authoring',inventory:inventoryOf(pack)},
    hold:{path:'registration',code:'unregistered-draft',
      reason:'Compiled draft requires a reviewed shared reader and restore binding.'}
  };
}
function model(input){
  if(input==='mine'||input==='house')return require('./registered.cjs').model(input);
  if(input&&typeof input==='object')inventoryOf(input);
  throw Error('Unregistered campaign. Authoring data alone cannot start a playtest.');
}
function begin(m,seed,party='standard'){
  if(!['standard','reverse'].includes(party))throw Error('Unknown party');
  return m.reader.start({seed,party});
}
function checkpoint(m,s){
  const v=m.reader.view(s);
  return {area:v.areaId,mode:v.mode,active:v.active,round:v.round,time:v.clock,
    hp:v.actors.map(a=>a.hp),offers:sha(JSON.stringify(v.actions.map(a=>a.id))),state:m.key(s)};
}
function checked(m,s){
  const restored=m.reader.restore(JSON.stringify(m.reader.save(s)));
  if(canonical(restored)!==canonical(s))throw Error('Restore mismatch');
  return restored;
}
function replay(m,{seed,party,ids}){
  let s=checked(m,begin(m,seed,party));
  const checkpoints=[checkpoint(m,s)];
  for(const id of ids){
    if(!m.reader.view(s).actions.some(a=>a.id===id))throw Error('Unissued ID '+id);
    s=checked(m,m.reader.act(s,id));
    checkpoints.push(checkpoint(m,s));
  }
  return {s,checkpoints};
}
// Edges retain their source save in memory. Only IDs leave the search.
function explore(m,{seed,party='standard',budget=100,rank=()=>0,start,linear=false}){
  if(!Number.isSafeInteger(budget)||budget<0)throw Error('Invalid action budget');
  const states=new Map(),queue=[],edges=[],hits=new Set();
  function add(s){
    const k=m.key(s);
    if(states.has(k))return states.get(k);
    const view=m.reader.view(s),node={s,k,out:[],remaining:view.actions.length};
    states.set(k,node);
    for(const action of view.actions)queue.push({node,action});
    return node;
  }
  add(start??begin(m,seed,party));
  while(queue.length&&edges.length<budget){
    let best=-Infinity,at=0;
    for(let i=0;i<queue.length;i++){
      const score=rank(queue[i],hits);
      if(score>best){best=score;at=i}
    }
    const [{node,action}]=queue.splice(at,1);
    const id=action.id,next=m.reader.act(node.s,id);
    hits.add(id);
    if(action.coverageId)hits.add(action.coverageId);
    if(linear)queue.length=0;
    const edge={node,id,to:add(next),next};
    edges.push(edge);node.out.push(edge);node.remaining--;
  }
  return {states,edges,hits,frontier:queue.length,stop:queue.length?'budget':'exhausted'};
}
module.exports={inventoryOf,draftReview,model,begin,checkpoint,checked,replay,explore};
