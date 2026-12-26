'use strict';
const {begin,explore,checked,checkpoint}=require('./model.cjs');


function policy(m,seed,linear){
  const gates=new Set(Object.values(m.inventory.gates).flat());
  const links=new Map((m.p.links??[]).map(r=>[r.id,r.to]));
  const objective=m.p.objective;
  let rng=seed>>>0;
  return ({node,action},hits)=>{
    const {id,kind}=action,s=node.s;
    // Sample only among issued alternatives. The party and dice also vary by seed.
    const jitter=linear?((rng=Math.imul(rng,1664525)+1013904223>>>0)/4294967296)*8:0;
    if(kind==='objective')return 200;
    if(s.mode==='combat'){
      const priority=kind==='attack'||/^(missile|bolt|blast):/.test(id)?110:id==='end'?94:20;
      return priority+jitter+s.commands.length*.01;
    }
    if(kind==='walk')return jitter;
    const progress=(objective?.requires??[]).filter(g=>s.done?.includes(g)).length;
    return (kind==='switch'?12:kind==='link'?26:35)+(hits.has(id)?0:20)+
      (gates.has(id)?14:0)+(objective&&links.get(id)===objective.area?12:0)+progress*3+jitter;
  };
}
function terminal(s){return ['complete','defeat'].includes(s.mode)}
// A node with any pending edge or a path to an ending is never a proven lock.
function closed(graph){
  const parents=new Map(),open=new Set();
  for(const n of graph.states.values()){
    if(n.remaining||terminal(n.s))open.add(n);
    parents.set(n,[]);
  }
  for(const {node,to} of graph.edges)parents.get(to).push(node);
  for(const n of open)for(const parent of parents.get(n))open.add(parent);
  return [...graph.states.values()].filter(n=>!open.has(n));
}
function diagnose(m,s,budget){
  const cp=checkpoint(m,s);
  try{checked(m,s)}catch{return {code:'invalid-reload',checkpoint:cp}}
  if(terminal(s))return null;
  const actions=m.reader.view(s).actions;
  if(!actions.length)return {code:'empty-menu',checkpoint:cp};
  const graph=explore(m,{start:s,budget});
  if(!graph.frontier&&![...graph.states.values()].some(n=>terminal(n.s))){
    // Registered offers have opaque IDs. Only the issuing view knows the action type.
    const movement=graph.edges.every(({node,id})=>{
      const kind=m.reader.view(node.s).actions.find(a=>a.id===id)?.kind;
      return ['walk','switch'].includes(kind);
    });
    return {code:movement?'stranded':'closed-cycle',checkpoint:cp};
  }
  return null;
}
function trace(m,prefix,s){
  const t={...prefix,ids:s.commands};
  let state=begin(m,prefix.seed,prefix.party);
  const checkpoints=[checkpoint(m,state)];
  for(const id of t.ids){
    state=m.reader.act(state,id);
    checkpoints.push(checkpoint(m,state));
  }
  return {...t,checkpoints};
}
function sample(m,{seed,party='standard',budget=100,linear=false,witness=false}){
  const prefix={seed,party};
  const graph=explore(m,{...prefix,budget,linear,rank:policy(m,seed,linear)});
  const states=[...graph.states.values()];
  const endings={},defeats=[],turns=[],triggers=new Set(),failures=[];
  let merges=0,cycles=0;
  for(const {node,id,to,next} of graph.edges){
    if(next!==to.s){
      merges++;
      if(to.s.commands.length<=node.s.commands.length&&to.s.commands.every((v,i)=>node.s.commands[i]===v))cycles++;
    }
    if(next.mode==='complete')for(const name of m.outcome(next))endings[name]??=trace(m,prefix,next);
    if(next.mode==='defeat'&&!defeats.length)defeats.push(trace(m,prefix,next));
    if(node.s.mode==='combat'||next.mode==='combat'||next.mode==='defeat')
      turns.push({step:next.commands.length,from:m.key(node.s),actor:node.s.active,id,after:checkpoint(m,next)});
  }
  const candidates=closed(graph).sort((a,b)=>a.s.commands.length-b.s.commands.length);
  for(const {s} of states){
    for(const id of Object.keys(s.world?.fired??{}))triggers.add(id);
    try{checked(m,s)}catch{candidates.unshift({s})}
  }
  candidates.sort((a,b)=>a.s.commands.length-b.s.commands.length);
  const tested=new Set();
  for(const {s} of candidates){
    if(tested.has(m.key(s)))continue;
    const discovery={...prefix,ids:s.commands},fresh=unchecked(m,discovery);
    const fault=diagnose(m,fresh,budget);
    if(!fault||fault.checkpoint.state!==m.key(s))continue;
    if(!failures.some(f=>f.code===fault.code))failures.push({...discovery,...fault});
    // Suppress downstream duplicates in the same closed region.
    if(fault.code==='invalid-reload')continue;
    const region=new Set([graph.states.get(m.key(s))]);
    for(const n of region){tested.add(n.k);for(const edge of n.out)region.add(edge.to)}
  }
  const covered={areas:[...new Set(states.map(n=>n.s.areaId))],actions:m.inventory.actions.filter(id=>graph.hits.has(id)),
    endings:Object.keys(endings),triggers:[...triggers]};
  const missing=Object.fromEntries(Object.keys(covered).map(k=>[k,m.inventory[k].filter(x=>!covered[k].includes(x))]));
  const unresolved=states.filter(n=>n.remaining);
  // Preserve one legal example even when no fault or ending was
  // discovered. A replay can then check the report against the owning reader.
  const longest=graph.edges.reduce((s,e)=>e.next.commands.length>s.commands.length?e.next:s,states[0].s);
  return {...prefix,...(witness?{witness:trace(m,prefix,longest)}:{}),
    policy:linear?'sample':'directed',budget,actions:graph.edges.length,states:states.length,
    merges,cycles,frontier:unresolved.reduce((n,x)=>n+x.remaining,0),stop:linear?(terminal(states.at(-1).s)?'ending':
      graph.frontier?'budget':'no-new-state'):graph.stop,unknown:unresolved.length,
    unresolved:unresolved.map(n=>({ids:n.s.commands,remaining:n.remaining})),covered,missing,endings,defeats,turns,failures};
}
function unchecked(m,{seed,party,ids}){
  let s=begin(m,seed,party);
  for(const id of ids){
    if(!m.reader.view(s).actions.some(a=>a.id===id))throw Error('Unissued ID '+id);
    s=m.reader.act(s,id);
  }
  return s;
}
module.exports={sample,diagnose,unchecked};
