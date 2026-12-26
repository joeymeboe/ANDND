'use strict';
const fs=require('node:fs'),path=require('node:path');
const {isDeepStrictEqual:equal}=require('node:util');
const {catalog,root}=require('../catalog66/index.cjs');
const {reader,registration}=require('./stage/reader.cjs');
const {sha,pin:digest}=require('../compiler64/verify.cjs');
const {randomUUID}=require('node:crypto');
const queue=require('./queue.cjs'),resolve=require('./resolve.cjs');

function files({manifest,pack,world}){
  return {'manifest.json':JSON.stringify(manifest),'pack.json':JSON.stringify(pack),
    ...(world?{'world.json':JSON.stringify(world)}:{})};
}
function same(dir,data){
  const names=fs.readdirSync(dir,{withFileTypes:true});
  return names.length===Object.keys(data).length&&names.every(n=>n.isFile()&&Object.hasOwn(data,n.name)&&
    fs.readFileSync(path.join(dir,n.name),'utf8')===data[n.name]);
}
// A hidden sibling keeps partial files outside catalog discovery.
function append(dir,entry){
  const before=catalog(dir),id=entry.pack.id,data=files(entry);
  if(!/^[a-z][a-z0-9_-]{0,63}$/.test(id)||['mine','death-house'].includes(id))throw Error('reserved or invalid ID');
  const target=path.join(dir,id);
  if(before.some(row=>row.id===id)){
    if(!same(target,data))throw Error('existing campaign differs');
    return {id,created:false};
  }
  const pending=fs.mkdtempSync(path.join(dir,'.pending-'));
  for(const [key,value] of Object.entries(data))fs.writeFileSync(path.join(pending,key),value,{flag:'wx'});
  fs.renameSync(pending,target);
  try{
    const after=catalog(dir);
    if(!equal(after.filter(row=>row.id!==id),before)||!equal(after.find(row=>row.id===id)?.pack,entry.pack))
      throw Error('catalog mismatch');
  }catch(e){fs.renameSync(target,pending);throw e}
  return {id,created:true,digest:sha(JSON.stringify(data))};
}
function safeDirectory(dir){
  if(typeof dir!=='string'||!dir||dir.split(path.sep).includes('..')||
    fs.realpathSync(dir)!==path.resolve(dir)||!fs.lstatSync(dir).isDirectory())
    throw Error('invalid or linked catalog directory');
}
function undo(directory,{id,digest,created}){
  safeDirectory(directory);
  const row=catalog(directory).find(r=>r.id===id);
  if(!created||row?.reader!=='standard-2014')throw Error('no creation receipt');
  const dir=path.join(directory,id);
  const keys=['manifest.json','pack.json'];
  if(fs.existsSync(path.join(dir,'world.json')))keys.push('world.json');
  const data=Object.fromEntries(keys.map(k=>[k,fs.readFileSync(path.join(dir,k),'utf8')]));
  if(!same(dir,data)||sha(JSON.stringify(data))!==digest)throw Error('changed entry');
  const archive=fs.mkdtempSync(path.join(directory,'.removed-'));
  fs.renameSync(dir,path.join(archive,id));
  return archive;
}
async function stage({dir,entry,approval,pin,install,journey}){
  const hold=registration();
  if(hold)throw Error(hold.reason);
  if(!pin||approval?.pin!==pin||Object.keys(approval).some(k=>!['pin','reviewed','permission','holds'].includes(k))||approval.reviewed!==true||!equal(approval.holds,[])||
    !['stage','install'].includes(approval.permission)||(install&&approval.permission!=='install'))
    throw Error('missing or stale independent approval or insufficient permission');
  const source=install||root;
  safeDirectory(source);
  const prior=catalog(source);
  const directory=fs.mkdtempSync(path.join(dir,'catalog-'));
  for(const row of prior)fs.cpSync(path.join(source,row.id),path.join(directory,row.id),{recursive:true});
  append(directory,entry);
  if(journey.ids.some(cmd=>cmd.startsWith('walk:')))throw Error('first path must use automatic walking');
  const app=await reader(directory,entry.pack.id,journey);
  if(!same(path.join(directory,entry.pack.id),files(entry)))throw Error('changed staged campaign');
  const result={directory,app};
  if(install){
    safeDirectory(source);
    if(!equal(catalog(source),prior))throw Error('catalog changed during check');
    result.installation=append(install,entry);
  }
  return result;
}
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
function write(file,obj){
  const temp=file+'.'+randomUUID();
  fs.writeFileSync(temp,JSON.stringify(obj,null,2)+'\n',{mode:0o600,flag:'wx'});
  fs.renameSync(temp,file);
}
function assignment(plan){
  const {id,sources,brief='',exclude=[]}=plan;
  if(!Array.isArray(sources)||!sources.length||sources.some(s=>sha(s.text)!==s.sha256))
    throw Error('invalid source pins');
  const requirements=plan.requirements??sources.flatMap(s=>s.text.split(/\r?\n/).flatMap((line,i)=>
    line.trim()?[{source:s.id+':'+(i+1)}]:[]));
  if(!Array.isArray(requirements)||!requirements.length)throw Error('missing source requirements');
  return {id:'author',payload:{version:1,id,sources,brief,requirements,exclude}};
}
function scoped(spec,{payload:p}){
  if(!spec||Object.hasOwn(spec,'resolution')||spec.version!==1||spec.id!==p.id||!equal(spec.sources,p.sources)||!equal(spec.exclude??[],p.exclude)||
     !Array.isArray(spec.requirements)||spec.requirements.length!==p.requirements.length)return false;
  const remaining=spec.requirements.slice();
  for(const expected of p.requirements){
    const i=remaining.findIndex(r=>r?.source===expected.source&&
      Object.entries(expected).every(([k,v])=>equal(v,r[k])));
    if(i<0)return false;
    remaining.splice(i,1);
  }
  return true;
}
async function run(plan,{dir,kind,worker,approval,install,review,intervention}={}){
  dir=path.resolve(dir);
  let parent=dir;
  while(!fs.existsSync(parent))parent=path.dirname(parent);
  safeDirectory(parent);
  for(const catalogDir of [root,...(install?[path.resolve(install)]:[])]){
    if(dir===catalogDir||dir.startsWith(catalogDir+path.sep))throw Error('work directory must be outside the catalog');
  }
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  safeDirectory(dir);
  const report={holds:[],pending:[]};
  try{
    if(install!==undefined)safeDirectory(install);
    const author=plan.mode==='author';
    if(!author&&plan.mode!=='resolve')throw Error('expected author or resolve');
    if(plan.holds!==undefined&&!equal(plan.holds,[]))throw Error('outstanding source holds');
    const jobs=author?[assignment(plan)]:resolve.packets(plan.input,plan.options);
    const {results,holds,pending,metrics}=await queue.run(jobs,{
      dir:path.join(dir,'queue'),kind,worker,review,intervention,
      validate:author?scoped:resolve.validate
    });
    Object.assign(report,{holds,pending,metrics});
    if(!holds.length&&!pending.length){
      let spec=results.author;
      if(!author){
        const answers=jobs.map(j=>results[j.id]);
        const resolution=resolve.resolve(plan.input,answers,plan.options);
        write(path.join(dir,'resolution.json'),resolution);
        report.claims=resolution.claims.length;
        holds.push(...resolution.holds);
        if(plan.template)spec={...plan.template,resolution:{input:plan.input,options:plan.options??{},answers}};
        else if(install||approval)throw Error('resolution alone cannot authorize staging');
      }
      if(spec&&!holds.length){
        if(spec.id!==plan.id)throw Error('campaign identity mismatch');
        const file=path.join(dir,'repair.json');
        const previous=fs.existsSync(file)?read(file):undefined;
        const candidate=require('./repair.cjs').repair(spec,{
          budget:plan.budget,traces:plan.paths,patch:plan.patch,previous
        });
        write(file,candidate);
        report.attempts=candidate.attempts;
        if(candidate.authoring)report.authoring=candidate.authoring;
        holds.push(...candidate.holds);
        if(!holds.length){
          const {pack,trace}=candidate;
          const manifest={id:plan.id,version:1,reader:'standard-2014',summary:plan.summary,credits:plan.credits};
          const entry={manifest,pack};
          const world=require('../world72/source.cjs').extract(pack,candidate.spec||spec);
          if(world)entry.world=world;
          const pin=digest({plan,spec,checked:candidate.spec,entry,paths:trace.paths.slice(0,plan.paths?.length)});
          Object.assign(report,{pin,revision:pack.revision,unknown:trace.unknown});
          if(!Array.isArray(plan.paths)||!plan.paths.length||plan.paths.some(t=>!(t.ids??t.order)?.length)||
             trace.paths[0]?.last?.mode!=='complete')throw Error('missing mandatory paths or first path incomplete');
          if(![plan.summary,plan.credits].every(t=>typeof t==='string'&&t.trim()))
            throw Error('missing summary or credits');
          for(const value of [plan.summary,plan.credits]){
            const text=value.toLowerCase().replace(/\s+/g,' ');
            const copied=spec.sources.some(({text:source})=>{
              const doc=source.toLowerCase().replace(/\s+/g,' ');
              for(let i=0;i+48<=text.length;i++)if(doc.includes(text.slice(i,i+48)))return true;
              return false;
            });
            if(copied||(spec.exclude||[]).some(x=>text.includes(x.toLowerCase().replace(/\s+/g,' ')))||
               spec.sources.some(s=>s.text.split(/\r?\n/).some(l=>l.trim().length>=12&&
                 text.includes(l.toLowerCase().trim().replace(/\s+/g,' ')))))throw Error('protected manifest text');
          }
          report.stage=await stage({dir,entry,approval,pin,install,journey:trace.paths[0]});
        }
      }
    }
  }catch(e){report.holds.push({reason:e.message})}
  write(path.join(dir,'receipt-'+randomUUID()+'.json'),report);
  write(path.join(dir,'latest.json'),report);
  return report;
}
module.exports={run,undo};
