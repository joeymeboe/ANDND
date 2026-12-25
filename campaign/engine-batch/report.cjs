'use strict';
const assert=require('node:assert/strict');
const {hash}=require('./worker.cjs');
const {progression}=require('./progression.cjs');
const label=s=>typeof s==='string'&&s.length>0&&s.trim()===s;
const byId=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
const digest=x=>hash(JSON.stringify(x));

function validate(name,part){
  assert(part&&typeof part.summary==='object'&&part.summary&&Array.isArray(part.rows)&&part.rows.length,name+' produced no rows');
  assert(Object.hasOwn(part.inputs,'campaign/engine-batch/'+name+'.cjs')&&
    Object.hasOwn(part.inputs,'campaign/engine-batch/worker.cjs'),name+' missing input pins');
  const seen=new Set();
  for(const {id,group,state,issues,data} of part.rows){
    assert(label(id)&&!seen.has(id)&&label(group),name+' duplicate or invalid row '+id);
    seen.add(id);
    assert(['ready','review','held'].includes(state)&&Array.isArray(issues)&&
      (state==='ready')===(issues.length===0)&&issues.every(i=>label(i.code)&&label(i.action))&&
      new Set(issues.map(i=>i.code)).size===issues.length,'Invalid disposition for '+id);
    assert(data&&typeof data==='object'&&!Array.isArray(data),'Missing evidence for '+id);
    if(data.spells!==undefined)assert(Array.isArray(data.spells)&&data.spells.every(label)&&
      new Set(data.spells).size===data.spells.length,'Invalid spell dependency for '+id);
  }
  return part;
}

function compare(rows,previous=[]){
  const before=new Map(previous.map(r=>[r.id,r]));
  const out={added:[],changed:[],removed:[],regressed:[],unchanged:0};
  const rank={ready:0,review:1,held:2};
  for(const row of rows){
    const old=before.get(row.id);
    if(!old)out.added.push(row.id);
    else if(digest(row)===digest(old))out.unchanged++;
    else{
      out.changed.push(row.id);
      if(rank[row.state]>rank[old.state])out.regressed.push(row.id);
    }
    before.delete(row.id);
  }
  out.removed=[...before.keys()];
  return out;
}

function indexSpells(parts,delta,previous){
  if(!parts.spells)return null;
  const owners=['characters','magic'].filter(name=>parts[name]);
  const records=new Map(parts.spells.rows.map(r=>[r.id,{id:r.id,reader:r.data.live,level:r.data.level,
    ...Object.fromEntries(owners.map(name=>[name,[]]))}]));
  const dangling=[];
  for(const engine of owners)for(const row of parts[engine].rows)
    for(const spell of row.data.spells??[]){
      const entry=records.get(spell);
      if(entry)entry[engine].push(row.id);
      else dangling.push({engine,id:row.id,spell});
    }
  // Report removed links too, so a deleted reference cannot erase its review.
  const affected=new Map();
  function note(spell,source){
    if(!affected.has(spell))affected.set(spell,new Set());
    affected.get(spell).add(source);
  }
  if(previous?.spells){
    for(const spell of [...delta.spells.changed,...delta.spells.added,...delta.spells.removed])note(spell,'spells/'+spell);
    for(const engine of owners)if(previous[engine]){
      const changed=new Set([...delta[engine].changed,...delta[engine].added,...delta[engine].removed]);
      for(const row of [...parts[engine].rows,...previous[engine].rows])if(changed.has(row.id))
        for(const id of row.data.spells??[])note(id,engine+'/'+row.id);
    }
  }
  const impacts=[...affected.keys()].sort().map(id=>({id,changed:[...affected.get(id)].sort(),
    current:records.get(id)??null}));
  const unrepresented=parts.magic?[...records.values()].filter(r=>!r.magic.length).map(r=>r.id):[];
  return {owners,records:[...records.values()],dangling,unrepresented,impacts};
}

function report(parts,previous,target){
  const queue=new Map(),delta={},summary={};
  const add=(engine,id,state,code,action)=>{
    const key=JSON.stringify([engine,state,code,action]);
    if(!queue.has(key))queue.set(key,{engine,state,code,action,ids:[]});
    queue.get(key).ids.push(id);
  };
  for(const [name,part] of Object.entries(parts)){
    const rows=part.rows;
    delta[name]=compare(rows,previous?.[name]?.rows);
    const counts={ready:0,held:0,review:0};
    for(const r of rows){
      counts[r.state]++;
      for(const {code,action} of r.issues)add(name,r.id,r.state,code,action);
    }
    for(const id of delta[name].removed)add(name,id,'review','removed','Check removed identity against earlier evidence.');
    for(const id of delta[name].regressed)add(name,id,'review','regression','Compare the earlier result and review the changed disposition.');
    summary[name]={rows:rows.length,...counts,unchanged:delta[name].unchanged,
      changed:delta[name].changed.length,added:delta[name].added.length,removed:delta[name].removed.length};
  }
  const growth=parts.characters?progression(parts.characters.rows,target):null;
  if(growth)for(const gap of growth.checks)
    add('progression',gap.id+'@'+gap.from,'review','level-'+gap.from,gap.firstStep);
  const links=indexSpells(parts,delta,previous);
  for(const {engine,id,spell} of links?.dangling??[])
    add(engine,id+' → '+spell,'held','unknown-spell','Check the spell ID and bound edition.');
  for(const id of links?.unrepresented??[])
    add('magic',id,'review','missing-spell','Supply an explicit effect or silence policy.');
  const groups=[...queue.values()].sort((a,b)=>b.ids.length-a.ids.length);
  return {summary,groups,delta,links,growth};
}
module.exports={report,validate,byId};
