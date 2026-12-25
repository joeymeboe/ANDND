#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {model,replay}=require('./model.cjs');
const {sample,diagnose,unchecked}=require('./run.cjs');
const {minimize}=require('./reduce.cjs');

function benchmark(pack,{seeds=[1,37],budget=64}={}){
  if(!Array.isArray(seeds)||!seeds.length||!seeds.every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff))
    throw Error('Expected uint32 seeds');
  const m=model(pack),runs=[],issues=new Map();
  for(const [i,seed] of seeds.entries()){
    const r=sample(m,{seed,budget,linear:i>0,party:i%2?'reverse':'standard'});
    for(const f of r.failures){
      const trace=minimize(m,f,budget);
      if(!issues.has(f.code)||trace.ids.length<issues.get(f.code).ids.length)issues.set(f.code,trace);
    }
    runs.push(r);
  }
  const missing={};
  for(const k of Object.keys(runs[0].covered))
    missing[k]=m.inventory[k].filter(id=>runs.every(r=>!r.covered[k].includes(id)));
  return {version:1,pack:m.p.id,revision:m.p.revision,budget,inventory:m.inventory,samples:runs.length,
    actions:runs.reduce((n,r)=>n+r.actions,0),missing,runs,regressions:[...issues.values()]};
}
function persist(dir,report){
  fs.mkdirSync(dir,{recursive:true});
  const changed=[];
  function write(file,data){
    const dest=path.join(dir,file),body=JSON.stringify(data,null,2)+'\n';
    if(fs.existsSync(dest)&&fs.readFileSync(dest,'utf8')===body)return;
    fs.writeFileSync(dest,body,{mode:0o600});changed.push(file);
  }
  const {pack,revision,budget}=report;
  for(const regression of report.regressions)
    write(regression.faultId+'.json',{pack,revision,budget,regression});
  write('coverage.json',report);
  return changed;
}
function reproduce(pack,{revision,budget,regression}){
  const m=model(pack);
  if(m.p.revision!==revision)throw Error('Wrong pack revision');
  const s=unchecked(m,regression),fault=diagnose(m,s,budget);
  if(!fault||fault.code!==regression.code||JSON.stringify(fault.checkpoint)!==JSON.stringify(regression.checkpoint))
    throw Error('Failure did not reproduce');
  return fault;
}
if(require.main===module){
  const [file,dir,budget='64',seeds='1,37']=process.argv.slice(2);
  if(!dir)throw Error('Usage: index.cjs house|mine output-directory [budget] [seed,...] OR index.cjs house|mine --replay regression.json');
  const load=f=>JSON.parse(fs.readFileSync(f,'utf8'));
  const pack=['house','mine'].includes(file)?file:load(file);
  if(typeof pack==='string'&&pack!==file)throw Error('Use a registered campaign ID directly');
  if(dir==='--replay')console.log(JSON.stringify(reproduce(pack,load(budget))));
  else{
    if(!/^\d+(,\d+)*$/.test(seeds))throw Error('Expected comma-separated seeds');
    const report=benchmark(pack,{budget:Number(budget),seeds:seeds.split(',').map(Number)});
    const changed=persist(dir,report);
    console.log(JSON.stringify({changed,samples:report.samples,actions:report.actions,regressions:report.regressions.length,
      unknown:report.runs.map(r=>r.unknown),missing:report.missing}));
  }
}
module.exports={benchmark,persist,reproduce,model,replay};
