'use strict';
// Private offline compiler. A proposed review is never an approval. Runtime
// only loads the separate release catalog and has no path to this workspace.
const path=require('node:path'),fs=require('node:fs');
const C=require('./release/catalog.cjs');
const {fingerprint}=require('../../room-build/visibility/index.cjs');
const space=require('./space/index.cjs');
const root=path.resolve(__dirname,'../../../private');
const file=path.join(root,'mapmaking/v1/root/inputs.json');
const output=path.join(root,'mapmaking/v2/build');
const seed='440ab5c1a76657a43e7a5b8add43e9ed073a3981feb0633241ae69464f823c1f';
function existing({id,prior}){
  if(!prior?.pin||!/^5\.[234]$/.test(prior.group)||!/^chat[1-4]$/.test(prior.author)||
     !/^[a-z0-9-]+$/.test(id))return;
  const p=path.join(root,'room-builder/v1',prior.group,prior.author,id,'review.json');
  if(fs.existsSync(p))return C.read(p);
}
function candidate(input,result,survey){
  const {id,entry,prior}=input;
  const v=result.value,registered=entry?.room;
  const scene=v?.reused?input.scene:v?.scene;
  const holds=new Set([...result.findings,...survey.findings].filter(f=>f.severity==='hold').map(f=>f.code));
  if(prior?.holds?.length||prior?.state==='held')holds.add('author-review');
  const row={id,holds:[...holds],digest:null,kind:v?.kind??'held'};
  if(!scene||!registered||survey.report.invalid||scene.room!==id||v.authority!=='unchanged')return {row};
  try{
    const known=input.review??existing(input);
    const digest=fingerprint(registered,scene);
    const bindings=scene.placements.filter(m=>m.action&&registered.actions.some(a=>a.visual&&a.key===m.action))
      .map(m=>({id:m.id,action:m.action}));
    const suggested={version:1,room:id,revision:scene.revision,digest,bindings,
      sight:survey.report.partial||registered.outline.internal.length?'partial-room':'open-room'};
    const review=input.pilot&&v.reused?null:known??suggested;
    if(!known&&review!==null)row.holds.push('review-needed');
    const out=C.describe({scene,registered,review});
    row.digest=out.digest;
    row.authority=out.digest===seed?'existing-release':known?'reviewed-study':'proposed';
    return {row,record:out.record};
  }catch{row.holds.push('stale-or-incompatible-review');return {row}}
}
async function buildBatch(inputs,providers={},options={}){
  const {register}=options;
  const survey=space.batch(inputs,register);
  // Keep the original authority for v1's validation of any supplements.
  const dress=require('./dress/index.cjs');
  const batch=await dress.buildBatch(inputs,providers,options);
  const decisions=batch.value.rows.map(({result},i)=>candidate(inputs[i],result,survey.rows[i]));
  for(const {record,row} of decisions)if(record){
    try{row.floorCoverage=require('./floor-audit.cjs').gate(record)}
    catch{row.floorCoverage={status:'hold',issues:{'invalid-input':1}}}
    if(row.floorCoverage.status==='hold')row.holds.push('floor-coverage');
  }
  const rows=decisions.map(d=>d.row);
  const counts={rooms:rows.length,packaged:rows.filter(r=>r.digest).length,
    reviewedStudies:rows.filter(r=>r.authority==='reviewed-study').length,
    proposed:rows.filter(r=>r.authority==='proposed').length,
    existingRelease:rows.filter(r=>r.authority==='existing-release').length,
    rebuilt:batch.value.rebuilt,reused:batch.value.reused};
  return {version:2,counts,survey,fitting:batch.value,decisions};
}
async function prepare(source=file,dir=output){
  const {inputs,register}=C.read(source);
  const cache=require('./dress/index.cjs').disk(path.join(dir,'cache'));
  const {counts,decisions,survey,fitting}=await buildBatch(inputs,{}, {register,cache});
  const objects=path.join(dir,'candidates');
  fs.mkdirSync(objects,{recursive:true,mode:0o700});
  for(const {row,record} of decisions)if(record){
    const target=path.join(objects,row.digest+'.json');
    if(!fs.existsSync(target)||C.hash(C.read(target))!==row.digest)C.atomic(target,record);
  }
  C.atomic(path.join(dir,'assessment.json'),{version:2,counts,rows:decisions.map(d=>d.row),
    survey,summary:fitting.summary,queue:fitting.queue});
  return {counts,survey:survey.report,fitting:fitting.summary.dress};
}
function changeSet(dir,pins){
  const report=C.read(path.join(dir,'assessment.json'));
  const changes={};
  for(const [id,digest] of Object.entries(pins)){
    if(digest===null){changes[id]=null;continue}
    const row=report.rows.find(r=>r.id===id&&r.digest===digest);
    if(!row||!/^[0-9a-f]{64}$/.test(digest))throw Error('Expected an exact prepared candidate');
    if(row.authority!=='existing-release'&&row.holds.length)throw Error('Resolve open findings and prepare again');
    changes[id]=C.read(path.join(dir,'candidates',digest+'.json'));
  }
  return changes;
}
function bootstrap(dir,build=output){
  const pins={den:seed};
  return C.publish(dir,changeSet(build,pins),pins,null);
}
// Offline intake precedes registration. Never turn text or a graphic into a
// registered room, control, or publication grant in the generation path.
function interpret(args){
  const local=path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3');
  const python=process.env.ANDND_MAP_PYTHON||(fs.existsSync(local)?local:'python3');
  const result=require('node:child_process').spawnSync(python,
    ['-B','-m','campaign.mapmaking.source63',...args],{cwd:path.dirname(root),encoding:'utf8'});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error(result.stderr.trim()||result.stdout.trim()||'Source reader failed');
  return JSON.parse(result.stdout);
}
module.exports={prepare,buildBatch,changeSet,bootstrap,root,output,interpret};
if(require.main===module){
  process.umask(0o077);
  const [command,source,dir]=process.argv.slice(2);
  if(command==='autonomous'){
    require('../autonomous63/index.cjs').cli(process.argv.slice(3))
      .catch(e=>{console.error(e.message);process.exitCode=1});
    return;
  }
  if(command==='trace'){
    require('../atlas63/index.cjs').cli(process.argv.slice(3));
    return;
  }
  if(command==='interpret'){
    try{console.log(JSON.stringify(interpret(process.argv.slice(3))))}
    catch(error){console.error(error.message);process.exitCode=1}
    return;
  }
  if(command!=='prepare')throw Error('Usage: node campaign/mapmaking/v2/index.cjs prepare [input.json] [output-directory] or interpret|trace FILE ... --out DIRECTORY');
  prepare(source,dir).then(v=>{
    // Only the standard inventory shares the private source pins and review
    // history. Keep experiments and externally supplied batches separate.
    if(!source&&!dir)v.review=require('./review/index.cjs').run();
    console.log(JSON.stringify(v));
  }).catch(e=>{console.error(e.message);process.exitCode=1});
}
