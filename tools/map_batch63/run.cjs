'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const src=path.resolve('campaign/mapmaking/autonomous63'),P=require(src+'/index.cjs'),C=require(src+'/cache.cjs');
const check=require(src+'/check.cjs');
const {read,write,hash,disk}=C;
function scoreSheet(ref,plan){
  if(ref.cells&&ref.edges)return ref;
  if(!ref.floors||!ref.entry||!ref.walls||!ref.stairs||!ref.doors)return null;
  const model={...ref,floors:Object.entries(ref.floors).map(([id,rows])=>{
    const f=plan.floors.find(f=>f.id===id);assert(f);
    return {id,rows,layer:f.layer,rotation:f.rotation};
  })};
  const {cells,edges,entry}=check.source(model,new Set(ref.blocked??[]));
  assert.deepEqual(ref.entry,plan.entry);
  return {cells,edges,entry,props:ref.props,actions:ref.actions,encounters:ref.encounters,states:ref.states};
}
async function processMap({id,dir:folder,title=id},orig,base,root,proofs,state){
  assert(orig?.files?.length && orig.sha256.length===orig.files.length,'missing original pins');
  orig.files.forEach((f,i)=>assert.equal(disk(path.resolve(base,f)),orig.sha256[i],'original digest mismatch'));
  assert(typeof title==='string'&&!/[<&>]/.test(title),'invalid preview title');
  state.next='Correct only this prepared submission and its decision ledger. Keep the reference independent.';
  const files=['notes.md','survey.json','expected.json','decisions.json'];
  if(fs.existsSync(path.join(folder,'scenario.json')))files.push('scenario.json');
  const identity=Object.fromEntries(files.map(f=>[f,disk(path.join(folder,f))]));
  const input=hash([orig,identity,C.versions().digest]);
  const dir=C.privateDir(path.join(root,'snapshots',id,input));
  for(const f of files){
    const target=path.join(dir,f);
    if(!fs.existsSync(target))fs.copyFileSync(path.join(folder,f),target,fs.constants.COPYFILE_EXCL);
    assert.equal(disk(target),identity[f]);
  }
  const exists=name=>files.includes(name);
  const survey=read(path.join(dir,'survey.json'));
  const expectations=scoreSheet(read(path.join(dir,'expected.json')),survey);
  assert(expectations,'missing independent score sheet');
  const list=read(path.join(dir,'decisions.json'));
  assert(Array.isArray(list)&&list.every(d=>typeof d.type==='string'&&d.type&&d.cause),'invalid decision ledger');
  const interventions=[...orig.interventions,...list.map(({type,role='Astra Low',cause})=>({type,role,cause}))];
  const job={id,files:['notes.md'],survey:'survey.json',reference:'score.json',interventions,disposable:true};
  if(exists('scenario.json'))job.scenario='scenario.json';
  for(const [file,obj] of Object.entries({'score.json':expectations,'job.json':{version:1,jobs:[job]},'source.json':{identity,orig}})){
    const target=path.join(dir,file);
    if(!write(target,obj,true))assert.equal(disk(target),hash(obj),'changed frozen snapshot');
  }
  const out=path.join(root,'runs');
  const run=await P.batch(path.join(dir,'job.json'),out);
  state.receipt='batch-'+hash(run)+'.json';
  const r=run.results[0];
  assert(r.verified&&r.staged&&!r.holds.length,r.holds.slice(0,3).join(' / ')||'unstaged');
  state.next='Inspect staged replay and local browser setup. Retry without changing map inputs.';
  const walk=require('./walk.cjs')(path.join(out,state.receipt),dir,title);
  assert(walk.replayed);
  const browserReused=proofs.some(p=>p.id===id&&p.browser===walk.browser&&p.replayed);
  if(!browserReused)await require('./browser.cjs')(dir,walk);
  const html=id+'.html';
  assert.equal(disk(path.join(dir,html)),walk.browser);
  fs.copyFileSync(path.join(dir,html),path.join(root,html));
  const {measured,...metrics}=walk;
  const map={...metrics,input,receipt:state.receipt,browserReused,staged:true,cells:r.counts.cells,
    grouped:list.length,groups:Object.fromEntries(Object.entries(Object.groupBy(list,d=>d.type)).map(([k,v])=>[k,v.length])),
    baselineSetup:orig.interventions.length,recordDigest:identity['decisions.json'],automaticRetries:r.automaticRetries};
  write(path.join(dir,'summary.json'),map);
  return {walk,map};
}
async function main(){
  const [file,output]=process.argv.slice(2),manifest=read(file);
  const {benchmark,maps:jobs,verified}=manifest,source=read(benchmark);
  assert(source.version===1&&Array.isArray(jobs)&&jobs.length,'invalid manifest');
  const ids=jobs.map(j=>j.id);
  assert(new Set(ids).size===ids.length&&ids.every(id=>typeof id==='string'&&/^[a-z][a-z0-9-]{0,95}$/.test(id)&&!(id in Object.prototype)),'invalid or duplicate map id');
  const root=C.privateDir(output),marker=path.join(root,'batch63.json');
  if(!fs.readdirSync(root).length)write(marker,{ids},true);
  assert.deepEqual(read(marker),{ids},'use a dedicated output folder for this roster');
  const previous=path.join(root,'report.json'),old=fs.existsSync(previous)?read(previous):{};
  const proofs=old.maps??[];
  if(verified){
    assert.equal(path.resolve(verified),path.resolve('evidence/production/autonomous63/assisted/results.json'));
    proofs.push(...read(verified).maps);
  }
  const maps=[],walks=[],exceptions=[],attempts=old.attempts??[];
  for(const job of jobs){
    const state={id:job.id,next:'Check benchmark and original file paths against trusted pins.'};
    try{
      const matches=source.jobs.filter(o=>o.id===job.id);
      assert.equal(matches.length,1,'missing or duplicate benchmark id');
      const {map,walk}=await processMap(job,matches[0],path.dirname(benchmark),root,proofs,state);
      maps.push(map);walks.push(walk);
    }catch(e){
      if(/EPERM|EACCES|spawnSync|playwright|browserType|chromium/i.test(e.message))
        state.next='Check offline runtime permissions and dependencies. Retry unchanged inputs with required approval.';
      exceptions.push({...state,reason:e.message.slice(0,320)});
    }
  }
  const totals={staged:maps.length,held:exceptions.length};
  for(const k of ['cells','steps','landmarks','reloads','grouped','baselineSetup','automaticRetries'])
    totals[k]=maps.reduce((n,m)=>n+m[k],0);
  attempts.push({manifest:disk(file),benchmark:disk(benchmark),receipts:maps.map(m=>m.receipt),exceptions});
  write(path.join(root,'walks.json'),walks);
  write(previous,{maps,totals,exceptions,attempts});
  console.log(JSON.stringify({totals,exceptions}));
  if(exceptions.length)process.exitCode=2;
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
