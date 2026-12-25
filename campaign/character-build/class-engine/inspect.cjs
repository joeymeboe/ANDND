'use strict';
// Fast path from one queue entry to an earned build or exact missing case.
// Only synthetic defaults and supplied values enter here. Never open a save.
const {parseArgs}=require('node:util');
const {classEngine}=require('../index.cjs');
function inspect(args){
  const {values:{actor,path,level,power,full}}=parseArgs({args,options:{
    actor:{type:'string',default:'hero'},path:{type:'string'},level:{type:'string'},
    power:{type:'string'},full:{type:'boolean'}
  }});
  const engine=classEngine(),spec={actor,path,level:level===undefined?undefined:Number(level)};
  if(power!==undefined){
    const result=engine.example(power,spec);
    if(full)return result;
    const {build,selected,cards}=result;
    return {actor,path:build.path,level:build.level,selected,cards};
  }
  const paths=engine.paths();
  if(path===undefined){
    if(level!==undefined)throw Error('Choose a path or a power with --level');
    return paths;
  }
  const matches=paths.filter(r=>r.path===path);
  if(matches.length!==1)throw Error('Expected one selectable path');
  const {cls,through}=matches[0];
  const build=engine.build({...spec,cls,level:spec.level??through});
  const plan=engine.plan(build);
  if(full)return {build,plan};
  const {earned,inactive,powers,actions}=plan;
  return {actor,cls,path,level:build.level,earned,inactive,pools:actions.pools,
    directActions:[...new Set(actions.cards.map(c=>c.id))],
    learned:build.sheet.learning?.origins.map(o=>o.id),
    powerRows:Object.fromEntries(['supported','held','later'].map(s=>[s,powers.filter(r=>r.state===s).length])),
    holds:[...new Set(powers.filter(r=>r.state==='held').map(r=>r.reason))]};
}
if(require.main===module){
  try{console.log(JSON.stringify(inspect(process.argv.slice(2)),null,2))}
  catch(error){console.error(error.message);process.exitCode=1}
}
module.exports={inspect};
