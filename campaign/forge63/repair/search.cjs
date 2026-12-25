'use strict';
const {model,explore,replay,begin,checked,checkpoint}=require('../../playtesting70/model.cjs');
const {route}=require('./route.cjs');
const {diagnose}=require('../../playtesting70/run.cjs');

// Favor new actions and completing the current encounter over tile permutations.
function rank({node,action},hits){
  const {kind,id}=action;
  if(node.s.mode==='combat')return kind==='attack'||id.startsWith('missile:')?45:id==='end'?18:1;
  if(kind==='walk')return 0;
  if(kind==='switch')return 2;
  return (kind==='objective'?100:kind==='link'?20:40)+(hits.has(id)?0:30)+node.s.done.length;
}

// Save.restore replays the prefix. For long supplied paths allow one complete
// replay at the final checkpoint instead of replaying every prefix.
function finalReplay(m,{seed,party,ids}){
  let s=begin(m,seed,party),previous=s;
  const areas=new Set([s.areaId]);
  for(const id of ids){
    previous=s;
    s=m.reader.act(s,id);
    areas.add(s.areaId);
  }
  s=checked(m,s);
  return {s,areas,restores:1,last:checkpoint(m,s),goals:s.mode==='complete'?m.outcome(previous):[]};
}

function everyReplay(m,path){
  const {s,checkpoints}=replay(m,path);
  const goals=s.mode==='complete'?m.outcome(replay(m,{...path,ids:path.ids.slice(0,-1)}).s):[];
  return {s,areas:checkpoints.map(c=>c.area),restores:checkpoints.length,last:checkpoints.at(-1),goals};
}

function search(pack,budget,traces){
  const m=model(pack),graph=explore(m,{seed:1,budget,rank});
  const observed=new Set(),endings=new Set(),paths=[],holds=[];
  const want=new Set([...m.inventory.actions,...m.inventory.areas,...m.inventory.triggers]);
  const links=new Set(pack.links.map(l=>l.id));
  function confirm(input,required){
    const {seed=1,party='standard',ids,restore='every'}=input;
    if(!['every','final'].includes(restore))throw Error('bad restore mode');
    if(!Array.isArray(ids)||!ids.every(id=>typeof id==='string'))throw Error('bad trace');
    const path={seed,party,ids};
    const {s,areas,restores,last,goals}=(restore==='final'?finalReplay:everyReplay)(m,path);
    const hits=[...s.done,...Object.keys(s.world.fired),...areas,...ids.filter(id=>links.has(id))];
    if(required||hits.some(id=>!observed.has(id))||goals.some(id=>!endings.has(id))){
      paths.push({...path,restore,restores,last,goals});
      for(const id of hits)observed.add(id);
      for(const id of goals)endings.add(id);
    }
  }
  traces.forEach((t,i)=>{
    try{
      if(t.order!==undefined&&t.ids!==undefined)throw Error('ambiguous route');
      confirm(t.order===undefined?t:{...route(pack,t),restore:t.restore},true);
    }catch(e){
      holds.push({path:'traces.'+i,reason:'invalid or unreplayable mandatory path'+
        (/step \d+$/.test(e.message)?' at '+e.message.match(/step \d+$/)[0]:'')});
    }
  });
  // Prefer long successful traces. A failed fight is not evidence of victory.
  const candidates=[...graph.edges].reverse().sort((a,b)=>Number(b.next.mode==='complete')-Number(a.next.mode==='complete'));
  for(const {next:s} of candidates){
    const ids=s.commands;
    if([...s.done,...Object.keys(s.world.fired),s.areaId,...ids.filter(id=>links.has(id))].some(id=>!observed.has(id))||
      s.mode==='complete'&&endings.size<m.inventory.endings.length)confirm({ids},false);
  }
  const unknown=[...graph.states.values()].filter(n=>n.remaining).length;
  // Identify closed regions without turning a pending edge into a dead end.
  const open=new Set(),parents=new Map();
  for(const n of graph.states.values()){
    parents.set(n,[]);
    if(n.remaining||['complete','defeat'].includes(n.s.mode))open.add(n);
  }
  for(const {node,to} of graph.edges)parents.get(to).push(node);
  for(const n of open)for(const p of parents.get(n))open.add(p);
  for(const n of graph.states.values())if(!open.has(n)){
    const fault=diagnose(m,n.s,budget);
    holds.push({path:'runtime',reason:fault?.code||'closed region',ids:n.s.commands});
    break;
  }
  return {paths,unknown,stop:graph.stop,actions:graph.edges.length,holds,
    covered:[...observed],missing:[...want].filter(id=>!observed.has(id)),
    missingEndings:m.inventory.endings.filter(id=>!endings.has(id))};
}
module.exports={search};
