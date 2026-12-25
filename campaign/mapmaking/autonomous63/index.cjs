'use strict';
// One authoring command. The scoring reference is never passed to intake,
// registration, fitting, the player, or WebGL. No production release path.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const C=require('./cache.cjs'),B=require('./brief.cjs'),W=require('./world.cjs');
const J=require('./journey.cjs'),V=require('./visual.cjs'),A=require('./check.cjs'),S=require('./stage.cjs');
const {replay}=require('../v2/unified/reader.cjs');
const {hash,read,disk,write,privateDir}=C;
const check=(ok,why)=>{if(!ok)throw Error(why)};
function extract(mode,files){
  const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3');
  const py=process.env.ANDND_MAP_PYTHON||(fs.existsSync(local)?local:'python3');
  const result=spawnSync(py,['-B','-m','campaign.mapmaking.autonomous63.source',mode,...files],
    {cwd:C.root,encoding:'utf8',maxBuffer:128*1024*1024});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error('local '+mode+' failure '+result.stderr.slice(-500));
  return JSON.parse(result.stdout);
}
function citation(native,trace,artCount,withNotes){
  const pages=native.pages.filter(p=>!withNotes||Number(p.doc.slice(1))>artCount)
    .map(p=>({...p,hash:p.sourceSHA,lines:p.lines.map(l=>{
      const m=l.text.trim().match(/^floor\s+([+-]?\d+):?$/i);
      if(!m)return l;
      const sheets=trace.sheets.filter(s=>s.calibration.height===+m[1]);
      return sheets.length===1?{...l,text:'Floor '+sheets[0].id}:l;
    })}));
  const b=B.parse(pages);
  if(!b.regions.length)b.holds.push('no cited room inventories');
  const mapPages=new Map(native.pages.map(p=>[p.id,p]));
  for(const s of trace.sheets){
    if(mapPages.get(s.id)?.sourceSHA!==s.source.sha256)b.holds.push('unmatched map source '+s.id);
  }
  for(const loc of native.locations){
    const f=loc.doc+'p'+loc.page;
    const matches=b.regions.filter(r=>r.floor===f&&r.room===loc.key&&r.doc===loc.description.doc&&
      b.evidence.some(l=>l.id===r.source&&l.page===loc.description.page));
    if(matches.length!==1)b.holds.push('unmatched keyed location '+f+'/'+loc.key);
    else if(matches[0].marker)b.holds.push('duplicate marker '+matches[0].id);
    else matches[0].marker={panel:loc.panel,box:loc.box,source:f};
  }
  return b;
}
function filesOf(job,base){
  const resolve=f=>path.resolve(base,f);
  const files=job.files.map(resolve);
  const notes=files.filter(f=>/\.(txt|md)$/i.test(f));
  const art=files.slice(0,files.length-notes.length);
  check(files.length&&art.every(f=>/\.(png|jpe?g|webp|pdf|tiff?)$/i.test(f))&&
    files.slice(art.length).every(f=>notes.includes(f)),'maps must precede notes');
  check(job.survey?!art.length:art.length,'provide art or a survey with notes');
  return {files,art,notes,...Object.fromEntries(['survey','scenario','reference','texture'].filter(k=>job[k]).map(k=>[k,resolve(job[k])]))};
}
function pins(input){
  const pin=f=>{try{return disk(f)}catch{return null}};
  return Object.fromEntries(Object.entries(input).map(([k,x])=>[k,Array.isArray(x)?x.map(pin):pin(x)]));
}
function captured(dir,v){
  return !!v.output&&v.frames.length>0&&v.frames.every(f=>[...(f.angles??[]).flatMap(a=>[a.plain,a.marked]),
    ...(f.crop?[f.crop]:[])].every(id=>/^[a-f0-9]{64}$/.test(id)&&disk(path.join(dir,id+'.png'))===id));
}
function stage(dir,id,geo,evidence,save){
  const digest=S.hash(geo),auth=path.join(dir,'decision.json'),pair=path.join(dir,'disposable');
  const claim={decision:'test-only',reviewer:'disposable rehearsal',id,bundle:digest,evidence:S.hash(evidence)};
  if(!fs.existsSync(auth)){
    const {heads}=fs.existsSync(pair)?S.inspect(pair):S.init(pair);
    write(auth,{...claim,heads},true);
  }
  const approval=read(auth);
  check(Object.keys(claim).every(k=>approval[k]===claim[k]),'stale staging claim');
  const r=S.stage(pair,{id,geo,evidence,approval}),result=S.inspect(pair);
  check(result.rooms.every(x=>x[id]===digest)&&result.heads[0]===result.heads[1],'staging mismatch');
  const replayed=['left','right'].map(side=>{
    const copy=read(path.join(pair,side+'-'+digest+'.json'));
    return replay(copy,save,J.hooks(copy)).head;
  });
  check(replayed.every(h=>h===save.head),'staged replay mismatch');
  return {heads:result.heads,prior:r.previous,recovered:r.recovered,replayed,published:false};
}
async function attempt(job,base,root,version,after){
  const start=performance.now(),dir=privateDir(path.join(root,job.id)),events=[],holds=[];
  const input=filesOf(job,base),initial=pins(input);
  const manual=job.interventions??[];
  check(Array.isArray(manual)&&manual.every(e=>e.role&&e.cause&&e.type),'invalid intervention');
  const ticket={job,initial,version:version.digest};
  const runId=hash(ticket),run=privateDir(path.join(dir,runId));
  const first=path.join(dir,'first.json'),last=path.join(run,'result.json');
  const runStage=C.create(dir,version,events,e=>{write(path.join(run,'progress.json'),{ticket,events});after?.(job.id,e)});
  const result={id:job.id,runId,version:version.digest,holds,events,input:initial,
    prepared:!!input.survey,setup:manual.filter(e=>e.type==='setup').length,interventions:manual,
    decisions:manual.filter(e=>e.type!=='setup').length,automaticRetries:0,modelCalls:0,
    providerCalls:0,tokens:null,published:false,staged:false,verified:false,counts:{}};
  write(path.join(run,'ticket.json'),ticket,true);
  try{
    check(!Object.values(initial).flat().includes(null),'missing input');
    if(job.sha256)check(hash(job.sha256)===hash(initial.files),'input pin mismatch');
    const native=await runStage('native',[initial.files,input.files.map(f=>path.extname(f))],
      ()=>extract('native',input.files),x=>x.modelCalls===0&&x.pages.every(p=>p.sourceSHA===initial.files[+p.doc.slice(1)-1]));
    const trace=input.survey?{plan:read(input.survey),sheets:[],holds:[],modelCalls:0}:
      await runStage('trace',initial.art,()=>extract('trace',input.art),
        x=>x.modelCalls===0&&x.sheets.every(s=>s.source.sha256===initial.art[+s.id.split('p')[0].slice(1)-1]));
    const nativeHolds=[...native.holds];
    holds.push(...trace.holds);
    const b=await runStage('brief',[hash(native),trace.sheets.map(s=>[s.id,s.calibration.height]),input.art.length],
      ()=>citation(native,trace,input.art.length,input.notes.length));
    const mapping=require('./regions.cjs').regions(trace,b);
    const plan=mapping.plan;
    holds.push(...mapping.holds);
    write(path.join(run,'anchors.json'),mapping.links);
    // A structured survey may supply the exact missing native key. Match
    // the cited line, sheet and unique region, never just a similar title.
    const reconciled=[];
    for(const h of native.unresolved){
      if(h.reason!=='no matching heading')continue;
      const sheet=trace.sheets.find(s=>s.id===h.doc+'p'+h.page);
      const entry=sheet?.entries.find(e=>e.text===h.key&&String(e.box)===String(h.box));
      if(!entry)continue;
      const k=nativeHolds.indexOf(sheet.id+' '+h.reason);
      if(k>=0){nativeHolds.splice(k,1);reconciled.push(sheet.id+'/entry')}
    }
    if(input.survey)for(const h of native.unresolved){
      if(h.reason!=='unmatched heading')continue;
      const f=plan.floors.find(f=>f.id===h.scope?.floor);
      const rooms=b.regions.filter(r=>r.floor===f?.id);
      const r=rooms.filter(r=>r.doc===h.doc&&r.room===h.key&&b.evidence.some(l=>
        l.id===r.source&&l.page===h.page&&String(l.box)===String(h.box)));
      if(!f||r.length!==1||!(f.regions?.length?f.regions.some(z=>z.id===h.key):rooms.length===1))continue;
      const k=nativeHolds.indexOf(h.doc+'p'+h.page+' '+h.reason);
      if(k>=0){nativeHolds.splice(k,1);reconciled.push(r[0].id)}
    }
    result.reconciled=reconciled;
    holds.push(...nativeHolds,...b.holds);
    const reg=await runStage('graph',[plan],()=>W.register(plan,path.join(dir,'compiler')));
    holds.push(...reg.holds);
    const c=result.counts={pages:native.pages.length,matched:native.locations.length,
      unlinked:native.unresolved.length-reconciled.length,reconciled:reconciled.length,
      grounded:mapping.links.length,conflicts:native.conflicts.length,sheets:trace.sheets.length,
      grids:trace.sheets.filter(s=>s.calibration.grid).length,proposedFloors:trace.sheets.reduce((n,s)=>
        n+(s.surface?.rows.join('').match(/\./g)?.length??0),0),uncertain:trace.sheets.reduce((n,s)=>n+(s.surface?.uncertain.length??0),0),
      rooms:b.regions.length,obligations:b.obligations.length,objects:b.objects.length,actions:b.actions.length,
      cells:reg.cells?.filter(c=>c.status==='supported').length??0};
    result.reasons={native:nativeHolds.length,trace:trace.holds.length,brief:b.holds.length,geometry:reg.holds.length};
    if(reg.base&&b.regions.length){
      const scenario=input.scenario?read(input.scenario):{};
      const world=await runStage('fit',[hash(reg.base),hash(b),scenario],()=>W.assembleWorld(plan,reg,b,scenario));
      holds.push(...world.holds);
      c.placed=world.fits.reduce((n,f)=>n+f.placements.length,0);
      c.fitAttempts=world.fits.reduce((n,f)=>n+f.attempts.length,0);
      if(world.geo&&!holds.length){
        const g=world.geo;
        const j=await runStage('play',hash(g),()=>J.journey(g));
        holds.push(...j.holds);
        c.steps=j.steps.length;c.actionsExercised=j.proof.length;c.restores=j.recovery.length;
        const texture=input.texture?read(input.texture):{};
        check(Object.entries(texture).every(([k,v])=>['stone','slab'].includes(k)&&/^[0-9a-f]{6}$/i.test(v)),'unsupported texture');
        const views=j.views.map(v=>({...v,geo:{...v.geo,swatch:texture}}));
        const captures=privateDir(path.join(dir,'captures'));
        const visual=await runStage('pictures',[hash(g),hash(views)],()=>V.audit(g,views,captures),v=>captured(captures,v));
        c.captures=visual.captures;holds.push(...visual.holds);
        const evidence=await runStage('check',[hash(b),hash(world),hash(j),visual.output,initial.reference],
          ()=>A.verify(plan,b,world,j,visual,input.reference?read(input.reference):null));
        holds.push(...evidence.holds);
        check(hash(pins(input))===hash(initial),'source changed during run');
        const bundle={...g,swatch:texture};
        result.candidate=S.hash(bundle);result.verified=evidence.verified&&!holds.length;
        write(path.join(run,'candidate.json'),bundle);
        if(result.verified&&job.disposable===true){
          result.stage=stage(run,job.id,bundle,{...evidence,bundle:result.candidate},j.save);
          result.staged=true;
        }
      }
    }
    if(!input.reference)holds.push('independent source check unavailable');
    check(hash(pins(input))===hash(initial),'input changed during run');
    result.status=holds.length?'held':result.staged?'staged':'verified';
  }catch(e){
    result.status='failed';result.verified=false;holds.push(e.message);
  }
  result.holds=[...new Set(holds)];result.ms=Math.round(performance.now()-start);
  const record={...result,digest:hash(result)};
  write(last,record,true);
  write(path.join(run,'attempt-'+hash(record)+'.json'),record,true);
  write(first,record,true);
  const {digest,...prior}=read(first);
  check(digest===hash(prior),'invalid first attempt');
  return {...record,firstRun:prior.runId,firstStatus:prior.status,firstDigest:digest};
}
async function batch(file,output,after){
  const root=privateDir(output),manifest=read(file),version=C.versions(),base=path.dirname(file);
  check(manifest.version===1&&manifest.jobs?.length&&new Set(manifest.jobs.map(j=>j.id)).size===manifest.jobs.length&&
    manifest.jobs.every(j=>/^[a-z][a-z0-9-]{0,95}$/.test(j.id)&&!(j.id in Object.prototype)),'invalid roster');
  const freeze={jobs:manifest.jobs.map(j=>({id:j.id,pins:pins(filesOf(j,base))})),version,manifest:disk(file)};
  const pin=hash(freeze);
  write(path.join(root,'freeze-'+pin+'.json'),freeze,true);
  const results=[];
  for(const j of manifest.jobs)results.push(await attempt(j,base,root,version,after));
  check(hash(freeze.jobs)===hash(manifest.jobs.map(j=>({id:j.id,pins:pins(filesOf(j,base))})))&&
    disk(file)===freeze.manifest&&version.digest===C.versions().digest,'batch inputs changed');
  const receipt={pin,results};
  write(path.join(root,'batch-'+hash(receipt)+'.json'),receipt,true);
  return receipt;
}
function summary({pin,results}){
  return {pin,results:results.map(r=>({id:r.id,run:r.runId,first:r.firstStatus,status:r.status,
    firstDigest:r.firstDigest,prepared:r.prepared,setup:r.setup,decisions:r.decisions,automaticRetries:r.automaticRetries,
    modelCalls:r.modelCalls,providerCalls:r.providerCalls,tokens:r.tokens,
    holds:r.holds.length,reasons:r.reasons,counts:r.counts,ms:r.ms,staged:r.staged,
    stages:r.events.map(e=>e.name+(e.hit?' reused':''))}))};
}
async function cli([file,flag,output]){
  check(file&&flag==='--out'&&output,'autonomous batch.json --out private/mapmaking/autonomous63/run');
  const r=await batch(path.resolve(file),output);
  console.log(JSON.stringify(summary(r),null,2));
  if(r.results.some(row=>row.status==='failed'))process.exitCode=1;
}
module.exports={cli,batch,summary,stage,citation};
if(require.main===module)cli(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1});
