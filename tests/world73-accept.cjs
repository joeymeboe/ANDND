'use strict';
// With no arguments, run every offline lane. Arguments select lanes or
// individual checks. "capture [view ...]" rebuilds and photographs the app.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const lanes={
 land:['land','land-game'],
 objects:['objects','objects-game'],
 party:['party-ui','effects','party','party-pins','cards','pugilist'],
 sync:['sync'],
 fresh:['land-fresh']
};
const checks=Object.values(lanes).flat();
const views=['start','church','house','inn','square'];
const env={...process.env,
 NODE_PATH:process.env.NODE_PATH||path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules'),
 CHROME:process.env.CHROME||'/tmp/chromium'};
function select(args){
 if(args[0]==='campaign')return [['land-fresh',args]];
 if(args[0]==='capture'){
   if(args.slice(1).some(arg=>!views.includes(arg)))throw Error('Choose a capture from '+views.join(', '));
   return [['land-game',args.slice(1)]];
 }
 const chosen=new Set();
 for(const arg of args){
   if(Object.hasOwn(lanes,arg))lanes[arg].forEach(id=>chosen.add(id));
   else if(arg.startsWith('check=')&&checks.includes(arg.slice(6)))chosen.add(arg.slice(6));
   else if(checks.includes(arg))chosen.add(arg);
   else throw Error('Unknown offline check '+arg);
 }
 return checks.filter(id=>!args.length||chosen.has(id)).map(id=>[id,[]]);
}
function run(entries,exists=fs.existsSync,execute=spawnSync){
 const results=[];
 for(const [id,params] of entries){
   const file='tests/world73-'+id+'.cjs',start=performance.now();
   let result='missing',status=null;
   if(exists(path.join(root,file))){
     const child=execute(process.execPath,[file,...params],{cwd:root,stdio:'inherit',env});
     status=child.status;result=status===0?'pass':'fail';
   }
   results.push({id,result,status,elapsedMs:Math.round(performance.now()-start)});
 }
 return results;
}
const args=process.argv.slice(2);
if(args[0]==='--self-test'){
 const assert=require('node:assert/strict');
 assert.deepEqual(select([]).map(([id])=>id),checks);
 assert.deepEqual(select(['party-pins','party']).map(([id])=>id),lanes.party);
 assert.deepEqual(select(['capture','church']),[['land-game',['church']]]);
 assert.throws(()=>select(['not-a-check']));
 const seeded=run(select(['land']),p=>!p.endsWith('land-game.cjs'),()=>({status:1}));
 assert.deepEqual(seeded.map(r=>r.result),['fail','missing']);
 console.log('Detected seeded missing and failed checks. Selection and deduplication passed.');
}else if(args[0]==='--help'){
 console.log('node tests/world73-accept.cjs [land objects party sync fresh] | [check=NAME ...] | capture ['+views.join(' ')+']');
 console.log('node tests/world73-accept.cjs campaign PACK_DIRECTORY|--ember [PLAN.json]');
 console.log('Individual checks',checks.join(', '));
}else{
 const rows=run(select(args));
 const pass=rows.length>0&&rows.every(r=>r.result==='pass');
 console.table(rows);
 const report={checksPassed:pass,allListedChecksRun:!args.length,rows};
 const output=path.join(root,'evidence/production/world73/land');
 fs.mkdirSync(output,{recursive:true});
 if(args[0]!=='campaign')fs.writeFileSync(path.join(output,args.length?'selected.json':'suite.json'),JSON.stringify(report,null,2)+'\n');
 if(!pass)process.exitCode=1;
}
