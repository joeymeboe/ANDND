#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {assess,summary}=require('../../campaign/playtesting70/scenarios.cjs');
const goals={
  house:{id:'house',goal:'Finish both House journeys, keep decisions through loss of connectivity and reconcile the same saves',load:()=>require('./house.cjs')},
  door:{id:'door',goal:'Cross and return on the next tap with an outstanding save',load:()=>require('./door.cjs')},
  soul:{id:'soul',goal:'Use an earned power once and preserve its outcome',load:()=>require('./soul.cjs')}
};
async function play(id,{dir,controls}){
  if(!Object.hasOwn(goals,id))throw Error('Unknown playtest');
  const goal=goals[id];
  const result=await goal.load().run({dir,controls});
  return assess(goal,result,{controls});
}
async function main([id,...args]){
  if(!Object.hasOwn(goals,id)||args.some(k=>!['--controls','--record'].includes(k)))
    throw Error('Use door, soul or house with optional --controls and --record');
  const record=args.includes('--record')||!!process.env.ANDND_TEST_OUTPUT,controls=args.includes('--controls');
  let base=os.tmpdir();
  if(record){
    const root=path.resolve(__dirname,'../../private');
    base=path.resolve(process.env.ANDND_TEST_OUTPUT||path.join(root,'playtesting-v2'));
    if(!/^[\w.-]+(?:\/journeys)?$/.test(path.relative(root,base))||!base.startsWith(root+path.sep))
      throw Error('Invalid output directory');
    fs.mkdirSync(base,{recursive:true,mode:0o700});
    if(fs.realpathSync(base)!==base)throw Error('Linked output directory');
  }
  const dir=fs.mkdtempSync(path.join(base,id+'-'));
  try{
    const report=await play(id,{dir,controls});
    if(record)fs.writeFileSync(path.join(dir,'observations.json'),JSON.stringify(report,null,2)+'\n',
      {flag:'wx',mode:0o600});
    const proof=summary(report);
    if(record)proof.directory=path.basename(dir);
    console.log('PLAY-V2 '+JSON.stringify(proof));
    if(report.counts.failed)process.exitCode=1;
  }finally{
    if(record)console.error('Private observations · '+dir);
    else fs.rmSync(dir,{recursive:true,force:true});
  }
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e);process.exitCode=1});
module.exports={play};
