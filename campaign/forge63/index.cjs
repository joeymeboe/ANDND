#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const queue=require('./queue.cjs');
const {run,undo}=require('./stage.cjs');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
module.exports={run,undo};
async function main([file,dir,...args]){
  if(!dir)throw Error('expected PLAN.json DIR');
  const options={dir};
  while(args.length){
    const flag=args.shift(),value=args.shift();
    if(!value)throw Error('missing option');
    if(flag==='--exec')options.worker=queue.executable(value,path.resolve(dir,'queue'));
    else if(flag==='--approval')options.approval=read(value);
    else if(['--kind','--install','--review','--intervention'].includes(flag))options[flag.slice(2)]=value;
    else throw Error('unknown option');
  }
  const r=await run(read(file),options);
  console.log(JSON.stringify({...r,holds:r.holds.length}));
  if(r.holds.length||r.pending.length)process.exitCode=2;
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1});
