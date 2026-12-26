#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {model,replay,begin,checkpoint}=require('./model.cjs');
const {sample,diagnose}=require('./run.cjs');
const {minimize,checkpointFault}=require('./reduce.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const {sha}=require('../compiler64/verify.cjs');
const uint32=n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff;

function measure(m,{seeds=[1,37],budget=64,parties=undefined}={}){
  if(!Array.isArray(seeds)||!seeds.length||!seeds.every(uint32))
    throw Error('Expected uint32 seeds');
  if(parties===undefined)parties=seeds.map((_,i)=>i%2?'reverse':'standard');
  if(!Array.isArray(parties)||parties.length!==seeds.length||!parties.every(p=>['standard','reverse'].includes(p)))
    throw Error('Expected a registered party for each seed');
  const runs=[],issues=new Map();
  for(const [i,seed] of seeds.entries()){
    const r=sample(m,{seed,budget,linear:i>0,party:parties[i],witness:true});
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
function benchmark(pack,options){return measure(model(pack),options)}
function persist(dir,report){
  fs.mkdirSync(dir,{recursive:true});
  const changed=[];
  function write(file,data){
    const dest=path.join(dir,file),body=JSON.stringify(data,null,2)+'\n';
    if(fs.existsSync(dest)&&fs.readFileSync(dest,'utf8')===body)return;
    fs.writeFileSync(dest,body,{mode:0o600});changed.push(file);
  }
  const {pack,revision,budget}=report;
  for(const regression of report.regressions){
    if(!/^[a-f0-9]{64}$/.test(regression.faultId))throw Error('Invalid regression ID');
    write(regression.faultId+'.json',{pack,revision,budget,regression});
  }
  write('coverage.json',report);
  return changed;
}
function verifyFault(m,{pack,revision,budget,regression:r}){
  if(m.p.id!==pack)throw Error('Wrong campaign');
  if(m.p.revision!==revision)throw Error('Wrong pack revision');
  if(!Number.isSafeInteger(budget)||budget<0||budget!==r?.budget||!uint32(r.seed)||!['standard','reverse'].includes(r.party)||
    !Array.isArray(r.ids)||r.ids.length>budget||!Array.isArray(r.checkpoints)||r.checkpoints.length!==r.ids.length+1)
    throw Error('Invalid replay metadata');
  let s=begin(m,r.seed,r.party);
  for(let i=0;i<=r.ids.length;i++){
    if(!equal(checkpoint(m,s),r.checkpoints[i]))throw Error('Wrong replay checkpoint');
    if(i<r.ids.length)s=m.reader.act(s,r.ids[i]);
  }
  const fault=diagnose(m,s,budget);
  if(!fault||fault.code!==r.code||!equal(fault.checkpoint,r.checkpoint)||
    sha(JSON.stringify([revision,r.code,m.key(s)]))!==r.faultId)
    throw Error('Failure did not reproduce');
  return fault;
}
function reproduce(pack,record){return verifyFault(model(pack),record)}

// #71 supplies only registered options and inert stale evidence. Never replay
// commands from that evidence or use its file names. The caller owns the pin.
function recover(pack,{revision,budget,seeds,parties,current}){
  if(fs.readdirSync('.').length)throw Error('Expected an empty recovery stage');
  const m=model(pack);
  if(revision!==m.p.revision)return {held:'wrong-revision'};
  const report=measure(m,{budget,seeds,parties});
  for(const run of report.runs){
    if(!equal(replay(m,run.witness).checkpoints,run.witness.checkpoints))return {held:'witness-mismatch'};
  }
  let fault;
  if(current!==null){
    try{fault=checkpointFault(m,report,current)}
    catch{return {held:'ambiguous-report'}}
  }
  const reproduced=report.regressions.map(regression=>verifyFault(m,{pack,revision,budget,regression}));
  persist('.',report);
  return {reproduced,witnesses:report.runs.length,fault};
}
if(require.main===module){
  const [file,dir,budget='64',seeds='1,37']=process.argv.slice(2);
  if(!dir)throw Error('Usage: index.cjs house|mine output-directory [budget] [seed,...] OR index.cjs house|mine --replay regression.json');
  const load=f=>JSON.parse(fs.readFileSync(f,'utf8'));
  if(!['house','mine'].includes(file))throw Error('Use a registered campaign ID directly');
  const pack=file;
  if(dir==='--recover')console.log(JSON.stringify(recover(pack,load(0))));
  else if(dir==='--replay')console.log(JSON.stringify(reproduce(pack,load(budget))));
  else{
    if(!/^\d+(,\d+)*$/.test(seeds))throw Error('Expected comma-separated seeds');
    const report=benchmark(pack,{budget:Number(budget),seeds:seeds.split(',').map(Number)});
    const changed=persist(dir,report);
    console.log(JSON.stringify({changed,samples:report.samples,actions:report.actions,regressions:report.regressions.length,
      unknown:report.runs.map(r=>r.unknown),missing:report.missing}));
  }
}
module.exports={benchmark,persist,reproduce,model,replay};
