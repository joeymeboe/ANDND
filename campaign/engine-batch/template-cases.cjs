'use strict';
// Only for templates already validated by the character compiler. This makes
// disposable inputs for evaluate(), never a source of effects or live facts.
const {keyOf}=require('../character-build/validate.cjs');

// Different fields can address the same effect. Backtrack on collisions so
// that an earlier flexible pick cannot starve a later constrained one.
function selections(r,scores){
  const used=new Set(),picks=Object.fromEntries(r.choices.map(f=>[f.id,[]]));
  const key=(type,id)=>JSON.stringify([type,id]);
  for(const g of r.grants)if(g.id){
    if(g.type==='ability'&&scores[g.id]===20||used.has(key(g.type,g.id)))return null;
    used.add(key(g.type,g.id));
  }
  const fields=r.choices.map(f=>({...f,types:r.grants.filter(g=>g.pick===f.id).map(g=>g.type)}));
  let budget=4096;
  function choose(i,start){
    if(i===fields.length)return true;
    const {id,count,options,types}=fields[i],values=picks[id];
    for(let j=start;j<=options.length-(count-values.length);j++){
      if(--budget<0)return false;
      const value=options[j],keys=types.map(type=>key(type,value));
      if(types.includes('ability')&&scores[value]===20||keys.some(k=>used.has(k)))continue;
      for(const k of keys)used.add(k);
      values.push(value);
      if(values.length===count?choose(i+1,0):choose(i,j+1))return true;
      values.pop();
      for(const k of keys)used.delete(k);
    }
    return false;
  }
  return choose(0,0)?picks:null;
}

function templateCases(r,lookup){
  if(r.route!=='template')throw Error('Expected a compiled template');
  const chain=[r];
  while(chain.at(-1).parent)chain.push(lookup(chain.at(-1).parent));
  const level=Array.from({length:20},(_,i)=>i+1).find(n=>
    chain.every(t=>n>=(t.data.minLevel??1)&&!t.data.heldLevels?.includes(n)&&(!t.data.levels||t.data.levels.includes(n)))&&
    r.requires.every(g=>n>=(g.level??1)));
  if(!level)return null;
  const actor='hero',acquisition='template-preview',scores={},switches={},minima={};
  const context={actor,seat:actor,level,pin:r.revision,approved:[...new Set(chain.map(t=>t.source.digest))],
    acquisition,spent:[],owned:[],scores,switches};
  if(r.kind==='feat')switches.feats=true;
  for(const g of r.requires){
    if(g.award)context.award={actor,level,id:acquisition,kind:g.award,verified:true};
    if(g.class){
      if(context.cls&&context.cls!==g.class)return null;
      context.cls=g.class;
    }
    if(g.lineage){
      const prior=context.lineage;
      if(prior&&Object.keys(g.lineage).some(k=>prior[k]&&prior[k]!==g.lineage[k]))return null;
      context.lineage={...prior,...g.lineage,actor,verified:true,since:1};
    }
    if(g.switch)switches[g.switch]=true;
    if(g.score)minima[g.score]=Math.max(minima[g.score]??1,g.min);
  }
  Object.assign(scores,minima);
  for(const g of r.grants)if(g.type==='ability'){
    const ids=g.pick?r.choices.find(f=>f.id===g.pick).options:[g.id];
    for(const id of ids)scores[id]=Math.max(scores[id]??1,19);
  }
  const picks=selections(r,scores);
  if(!picks)return null;
  const denied=[];
  function deny(reason,edit){
    const input=structuredClone({context,picks});
    edit(input.context,input.picks);
    denied.push({reason,...input});
  }
  if(level>1)deny('level',c=>{c.level--;if(c.award)c.award.level=c.level});
  if(context.cls)deny('class',c=>delete c.cls);
  if(context.lineage)deny('lineage',c=>c.lineage.verified=false);
  if(context.award)deny('award',c=>c.award.verified=false);
  if(r.kind==='feat')deny('owned',c=>c.owned.push(r.id));
  for(const id of Object.keys(switches))deny('switch/'+id,c=>c.switches[id]=false);
  for(const [id,min] of Object.entries(minima))deny('score/'+id,c=>c.scores[id]=min-1);
  for(const g of r.grants)if(g.type==='ability'){
    for(const id of g.pick?picks[g.pick]:[g.id])deny('cap/'+id,c=>c.scores[id]=20);
  }
  for(const f of r.choices){
    deny('count/'+f.id,(_,p)=>p[f.id].pop());
    if(f.count>1)deny('distinct/'+f.id,(_,p)=>p[f.id][1]=p[f.id][0]);
  }
  if(!denied.length)deny('source',c=>c.approved=[]);
  return {context,picks,denied};
}

// No disposable host approvals or award records go in the batch output.
function checkDenials(r,denied,evaluate){
  return denied.map(({reason,context,picks})=>{
    const out=evaluate(keyOf(r),context,picks);
    if(out.eligible||out.grants.length||!out.reasons.length)throw Error('Template accepted invalid '+reason);
    return {boundary:reason,reasons:out.reasons};
  });
}
module.exports={templateCases,checkDenials};
