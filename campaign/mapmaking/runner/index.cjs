'use strict';
// Local desktop entry point. Full files and fit diagnostics are private.
const fs=require('node:fs'),path=require('node:path');
const {normalize,finding}=require('./brief/index.cjs');
const {observe,bindDispatch}=require('./state/index.cjs');
const {repair}=require('./repair/index.cjs');
const {batch,disk,digest}=require('./batch/index.cjs');
const {expand}=require('../../room-build/authoring/groups/groups.cjs');
const stock=require('../../room-build/assets/accessories/index.cjs');
const engine=digest([__filename,...['brief','state','repair','batch'].map(s=>path.join(__dirname,s,'index.cjs')),
  ...['placement','authoring'].flatMap(s=>{
    const base=path.join(__dirname,'../../room-build',s);
    return fs.readdirSync(base,{recursive:true}).filter(p=>p.endsWith('.cjs')).sort().map(p=>path.join(base,p));
  })].map(f=>fs.readFileSync(f,'utf8')));
function job(input,lib,revision){
 const {id,instruction,references,observation,options={}}=input;
 const {room,packet}=references;
 const normalized=normalize(instruction,references);
 const intent=normalized.value;
 const view=intent?observe(intent,observation):normalized;
 const kinds=new Set();
 if(intent)for(const m of expand(intent.entry.packet.file,packet.context,intent.entry.packet.recipe).file.objects)kinds.add(m.kind);
 const families=lib.catalog.models.filter(m=>kinds.has(m.kind)).map(m=>[m.id,m.revision??digest(m)]);
 return {id,intent,view,options,deps:{engine,input:digest([instruction,references,options]),shape:digest(room.outline),
    families,style:digest(intent?.environment??{}),state:digest(observation),renderer:revision}};
}
function runOne(task,lib,providers={}){
 if(!task.view.value)return task.view;
 const observed=task.view.value;
 const {fixed,preferred,maxAttempts}=task.options;
 const fit=repair(task.intent,lib,{fixed,preferred,maxAttempts,visible:observed.objects.map(m=>m.id),
    assess:providers.assess&&((plan)=>providers.assess(plan,observed))});
 if(!fit.value)return fit;
 const {plan}=fit.value;
 const targets=new Set(plan.placements.map(p=>p.id));
 const offers=observed.offers.map(c=>targets.has(c.object)?c:{...c,object:null});
 return {version:1,value:{fit:fit.value,observed:{...observed,offers,objects:observed.objects.filter(m=>targets.has(m.id))}},findings:[]};
}
async function run(inputs,providers={},options={}){
 const lib=providers.library??stock.open();
 const revision=providers.revision??'fixed-v1';
 if(providers.assess&&!providers.revision)throw Error('Supply the assessor revision');
 const jobs=inputs.map(input=>{
   try{return job(input,lib,revision)}
   catch{return {id:input.id,view:{version:1,value:null,findings:[finding('bad-source')]},
      deps:{engine,input:digest(input),shape:null,families:[],style:null,state:null,renderer:revision}}}
 });
 return batch(jobs,t=>runOne(t,lib,providers),options);
}
module.exports={normalize,observe,bindDispatch,repair,run,batch,disk,digest,job,runOne,engine};
if(require.main===module){
 const base=path.resolve('private/mapmaking/v1/1');
 const records=JSON.parse(fs.readFileSync(path.join(base,'inputs.json'),'utf8'));
 run(records,{}, {cache:disk(path.join(base,'cache'))}).then(({value:v})=>{
   fs.writeFileSync(path.join(base,'results.json'),JSON.stringify(v),{mode:0o600});
   console.log({rebuilt:v.rebuilt,reused:v.reused,held:v.rows.filter(r=>r.held).length,reviews:v.reviews.length});
 });
}
