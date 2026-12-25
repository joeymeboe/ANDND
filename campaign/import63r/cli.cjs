'use strict';
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {persist}=require('../playtesting70/index.cjs');
const {hash}=require('./match.cjs');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const json=x=>JSON.stringify(x,null,2)+'\n';
const write=(p,x)=>fs.writeFileSync(p,json(x),{mode:0o600,flag:'wx'});
function audit(result,source,directory,prior){
  const snapshot={decisions:result.decisions};
  if(result.approval&&typeof source==='string'&&prior)
    snapshot.approved={source,sheet:result.sheet,...prior};
  if(result.coverage){
    const {pack,revision,budget,regressions}=result.coverage;
    snapshot.coverage=json(result.coverage);
    snapshot.pack=json(result.pack??result.inspectionPack);
    snapshot.traces=regressions.map(regression=>json({pack,revision,budget,regression}));
  }
  const request=path.join(directory,'active','snapshot.json');
  write(request,snapshot);
  const fd=fs.openSync(request,'r');
  let proc;
  try{proc=spawnSync('python3',['-B','-m','campaign.import63r.history',directory],
    {stdio:[fd,'pipe','pipe'],encoding:'utf8',timeout:60000,maxBuffer:32*1024*1024});
  }finally{fs.closeSync(fd);fs.unlinkSync(request)}
  if(proc.status!==0)throw Error('Exception ledger check failed');
  return JSON.parse(proc.stdout);
}
function run(stage,[file,dest,history,answersFile,...extra]){
  if(!file||!dest||extra.length)throw Error('Expected INPUT.json private/NEW [private/LEDGER [ANSWERS.json]]');
  const input=read(file),root=fs.realpathSync('private')+path.sep;
  function local(p){
    const abs=path.resolve(p);
    if(!abs.startsWith(root)||fs.realpathSync(path.dirname(abs))!==path.dirname(abs))
      throw Error('Private directory required');
    return abs;
  }
  const out=local(dest);
  fs.mkdirSync(out,{mode:0o700});
  const directory=local(history??path.join(out,'history'));
  if(!fs.existsSync(directory))fs.mkdirSync(directory,{mode:0o700});
  if(directory===out||fs.realpathSync(directory)!==directory)throw Error('Separate local history required');
  const lock=path.join(directory,'active');
  fs.mkdirSync(lock,{mode:0o700});
  try{
    const file=path.join(directory,'choices.json');
    if(fs.existsSync(file)&&fs.realpathSync(file)!==file)throw Error('Linked history');
    const saved=fs.existsSync(file)?read(file):{ledger:[],approved:{}};
    const result=stage(input,{ledger:saved.ledger,answers:answersFile?read(answersFile):[]});
    const key=result.decisions.accepted.find(a=>a.id==='batch')?.key;
    const prior=saved.approved[key];
    result.history=audit(result,input.source,directory,prior);
    if(result.history.checks?.counts.held||prior&&hash(result.approval)!==hash(prior)){
      result.holds.push({stage:'71',reason:'Historical check failed'});
      result.status='held';
      if(result.pack){result.inspectionPack=result.pack;delete result.pack}
    }else if(key&&result.approval)saved.approved[key]=result.approval;
    saved.ledger=result.decisions.ledger;
    if(result.coverage)persist(out,result.coverage);
    write(path.join(out,'result.json'),result);
    if(result.pack)write(path.join(out,'pack.json'),result.pack);
    const pending=path.join(lock,'next.json');
    write(pending,saved);fs.renameSync(pending,file);
    return result;
  }finally{fs.rmdirSync(lock)}
}
function main(stage){
  process.umask(0o077);
  try{
    const r=run(stage,process.argv.slice(2));
    console.log(JSON.stringify({status:r.status,holds:r.holds.length,decisions:r.decisions.counts,
      history:r.history.checks?.counts,unexplored:r.unexplored}));
    if(!r.pack)process.exitCode=2;
  }catch{console.error('Import failed. Check input, answer keys, private paths and ledger.');process.exitCode=1}
}
module.exports={run,main};
