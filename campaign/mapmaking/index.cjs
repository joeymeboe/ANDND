'use strict';
// Private desktop pipeline. The index contains source and review data.
// Only display() may produce a candidate frame from an authorized slice.
const fs=require('node:fs'),path=require('node:path');
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const runner=require('./runner/index.cjs');
const {file,zeroTier}=require('../reply-limits.cjs');
const {digest}=runner;
const {reference}=require('../room-build/placement/coordinates.cjs');
const {expand}=require('../room-build/authoring/groups/groups.cjs');
const defaults={stock:require('./stock/index.cjs'),survey:require('./survey/index.cjs'),studio:require('./studio/index.cjs')};
const version=1;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sourceCode=[__filename,require.resolve('./stock/index.cjs'),require.resolve('./stock/templates/index.cjs'),...['survey','studio','../room-build/render'].flatMap(folder=>{
 const base=path.join(__dirname,folder);
 return fs.readdirSync(base,{recursive:true}).filter(p=>p.endsWith('.cjs')).sort().map(f=>path.join(base,f));
}),require.resolve('../room-preview31.cjs'),require.resolve('../room-art31.cjs'),require.resolve('../reply-limits.cjs')];
const renderer=digest([runner.engine,...sourceCode.map(f=>fs.readFileSync(f,'utf8'))]);
function issue(code,owner,suggestedChange,subject='room',severity='hold'){
 return {code,owner,severity,subject,cause:code,suggestedChange,evidenceRef:'mapmaking'};
}
const failed=(...args)=>({version,value:null,findings:[issue(...args)]});
function sameAuthority(before,after,register){
 if(equal(before,after))return true;
 const immutable=r=>{
   const {registration,hold,outline,samples,contacts,...other}=r;
   const {bounds,origin,...location}=registration;
   return {...other,location,samples:samples.map(({point,...x})=>x),contacts:contacts.map(({point,measure,...x})=>x)};
 };
 if(!equal(immutable(before),immutable(after)))return false;
 const reg=after.registration,coord=reference(register.floors[reg.floor],reg.bounds);
 if(!equal(before.registration.origin,reg.origin)&&!equal(reg.origin,[reg.layer,reg.bounds[0],reg.bounds[1]+reg.bounds[3]-1]))return false;
 const centered=s=>equal(s.point,coord.center(s.at).slice(0,2));
 return after.samples.every(centered)&&after.contacts.every(c=>!c.point||centered(c));
}
function pinned(scene,e,lib,tree){
 if(scene.room!==e.room.id||scene.version!==1||!equal(scene.outline,e.room.outline))return false;
 if(!['room','packet','brief','roles'].every(k=>scene.sources[k==='packet'?'indicators':k]===hash(e[k]??{})))return false;
 const items=new Map(scene.placements.map(m=>[m.id,m]));
 if(items.size!==scene.placements.length)return false;
 return tree.file.objects.every(m=>{
   const p=items.get(m.id);
   if(!p)return !m.required;
   return p.action===m.action&&p.kind===m.kind&&lib.catalog.models.some(v=>v.id===p.model&&v.kind===p.kind);
 });
}
function summarizeSurvey(s){
 if(!s.value)return null;
 return {positions:s.value.visibility.positions.length,contacts:s.value.contacts.length,
   sections:s.value.sections.length,outline:!!s.value.outline};
}
function sourceJob(input,register,lib,revision,providers){
 const {id,entry,observation,scene,style,profiles}=input;
 const kinds=new Set(entry?.packet?.file?.objects?.map(o=>o.kind));
 for(const p of scene?.placements??[])kinds.add(p.kind);
 if(entry?.packet?.recipe?.groups?.length){
   const {file,recipe,context}=entry.packet;
   try{for(const m of expand(file,context,recipe).file.objects)kinds.add(m.kind)}catch{}
 }
 if(input.arrangements||input.instruction?.groups?.length){
   const proposal=dress(input,lib,providers.stock,providers.stockOptions);
   if(proposal.value)for(const m of proposal.value.intent.entry.packet.file.objects)kinds.add(m.kind);
 }
 const frozen=register.rooms[id];
 const neighbors=(frozen?.contacts??[]).map(c=>register.rooms[c.destination]?.contacts?.find(r=>r.token===c.reverse)??null);
 const families=lib.catalog.models.filter(m=>kinds.has(m.kind)).map(m=>[m.id,m.revision??digest(m)]);
 return {id,input,deps:{input:digest(input),shape:digest([frozen,neighbors,profiles,register.floors?.[frozen?.registration?.floor]]),
   families,style:style??{},state:digest(observation??null),renderer:revision}};
}

// Validate the base inventory first. New opt-in templates can add only
// source-backed appearance. They never contribute bindings to the reader.
function dress(input,lib,stock,options){
 const source=input.instruction??input.entry;
 const short=!Object.hasOwn(source,'packet');
 const groups=short?source.groups??[]:[];
 const extra=groups.filter(g=>!['dining','tabletop','fireplace'].includes(g.template)||
    typeof g.seats==='number'||g.parts!==undefined);
 const base=extra.length?{...source,groups:groups.filter(g=>!extra.includes(g))}:source;
 const n=runner.normalize(base,input.entry);
 if(!n.value)return n;
 const intent=n.value,packet=intent.entry.packet;
 const {file}=expand(packet.file,packet.context,packet.recipe);
 const requested=[...extra,...input.arrangements??[]];
 const result=stock.expand(!requested.length?intent:{version,room:intent.room,objects:file.objects,groups:requested,
    overrides:intent.overrides,environment:intent.environment},{options,dressing:input.policy?.dressing===true});
 if(result?.version!==1||!result.value)return result??failed('stock',2,'Review the template and stock selection.');
 const {markers,components,variants,omissions}=result.value;
 const fixed={...input.fixed};
 if(!requested.length&&Object.keys(intent.overrides).length){
   for(const [id,change] of Object.entries(intent.overrides)){
     if(change.omit)return failed('legacy-omission',2,'Select the requested parts in the original recipe.');
     if(!variants[id]?.length)return failed('stock-override',2,'Choose a compatible design.');
     fixed[id]=variants[id][0];
   }
 }
 if(requested.length){
   const types=require('../room-build/authoring/schema/indicators.cjs').typesFromCatalog(lib.catalog);
   const original=new Map(file.objects.map(m=>[m.id,m]));
   const extraMarkers=markers.filter(m=>!original.has(m.id));
   if(extraMarkers.some(m=>m.action!==null||!components.some(c=>c.id===m.id)))
     return failed('unexpected-binding',2,'Generated dressing cannot introduce actions.');
   packet.file.objects.push(...extraMarkers);
   packet.context={...packet.context,types};
   for(const [id,override] of Object.entries(intent.overrides)){
     if(override.omit)continue;
     const ids=variants[id];
     if(!ids?.length||fixed[id]&&!ids.includes(fixed[id]))return failed('stock-override',2,'Choose an existing compatible design.');
     fixed[id]??=ids[0];
   }
   // Preserve the relationship when the requested role is unsupported.
   if(components.some(c=>c.relation==='above'))
     return failed('mantel-group',2,'Use a measured fireplace group to support mounted art.');
 }
 return {version,value:{intent,fixed,components,omissions},findings:result.findings};
}
function checkRelations(plan,components){
 const placed=new Map(plan.placements.map(p=>[p.id,p]));
 for(const c of components){
   const child=placed.get(c.id);
   if(!child)continue;
   const parent=placed.get(c.parent);
   if(!parent)return false;
   if(c.relation==='on'&&child.parent!==parent.id)return false;
   if(c.side){
     const [x,y,w,h]=parent.rect,[a,b,u,v]=child.rect;
     if(!({east:a>=x+w,west:a+u<=x,north:b+v<=y,south:b>=y+h})[c.side])return false;
   }
 }
 return true;
}

// Assemble only validated poses. Keep this structure private until the
// game reader supplies a current projection for this exact revision.
function materialize(plan,outline,lib){
 const {colors}=require('../room-art31.cjs');
 const pieces={},anchors={};
 for(const p of plan.placements){
   const piece=lib.piece(p.model,p.at,p.turn,colors);
   const [x,y,w,h]=p.rect;
   const faces=piece.faces.map(face=>({material:face.material,points:face.points.map(point=>{
     const q=point.map((v,i)=>Math.round(1e6*(v+p.offset[i]))/1e6);
     if(!q.every(Number.isFinite)||q[0]<x-1e-5||q[0]>x+w+1e-5||
       q[1]<y-1e-5||q[1]>y+h+1e-5||q[2]<0||q[2]>18)throw Error('mesh-hull');
     return q;
   })}));
   pieces[p.id]={faces};
   anchors[p.id]=p.at.map((n,i)=>n+p.offset[i]+(i===2?p.height/2:0));
 }
 const revision=digest([plan,outline,pieces]);
 return {...plan,outline,revision,pieces,anchors};
}

// Inspect exactly the chosen cutaway. Keep x2 raster depth, measure the
// actual board's 10 px pin and 6 px token, and sample the lit pixels.
function auditView(studio,pair,targets,objects=[],limits={},delivery=file){
 const {width,scene,bearing,budget}=pair.value;
 const keys=targets.actors.filter(Number.isInteger);
 const {anchors,portals}=targets;
 const samples=[],levels=[];
 const preview=require('../room-preview31.cjs');
 const shell=require('../room-build/render/shell/index.cjs');
 const surface={...scene};
 delete surface.bearing;
 if(bearing!=='south')surface.bearing=bearing;
 const projection=shell.create({
   preview:{...preview,raster(mesh,view){
     const image=preview.raster(mesh,view);
     samples.push({image,view});return image;
   }},
   indexed:{image(w,rgba){
     let sum=0;
     for(let i=0;i<rgba.length;i+=4)sum+=.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2];
     levels.push(sum*4/rgba.length);
     return '';
   }}
 }).render(surface,width);
 const views=samples.map(({image,view},i)=>{
   function rect(point,radius){
     const [x,y]=projection.cameras[i].project(anchors[point]);
     return [x-radius,y-radius,2*radius,2*radius];
   }
   const labels=portals.map((p,n)=>({id:'choice-'+n,rect:rect(p.point,10)}));
   const depthSamples=[...keys,...portals.map(p=>p.point)].map((key,n)=>{
     const actor=n<keys.length;
     const [x,y,z]=view.project(anchors[key].map(v=>v/10));
     const a=Math.floor(x),b=Math.floor(y),d=image.depth[b*view.width+a];
     const hit={subject:(actor?'actor-':'marker-')+n,role:actor?'actor':'marker',expected:z,visible:Number.isFinite(d)?d:z};
     if(hit.visible>z+(limits.depthTolerance??.05)){
       const left=Math.max(0,a-16),top=Math.max(0,b-16);
       const w=Math.min(view.width-left,32),h=Math.min(view.height-top,32);
       const px=Buffer.alloc(4*w*h);
       for(let j=0;j<h;j++){
         const start=4*((top+j)*view.width+left);
         image.pixels.copy(px,4*w*j,start,start+w*4);
       }
       hit.crop={width:w,height:h,rgba:px.toString('base64')};
     }
     return hit;
   });
   return {labels,depthSamples,actorRect:keys.length?rect(keys[0],6):null};
 });
 return studio.inspect({width,height:276,views,budget,lightLevel:Math.min(...levels)},
    {objects:studio.measureObjects(objects)},limits,delivery);
}

// A trusted reader has already selected every mesh and current choice.
// Never render an inventory, a stale scene, or a candidate-only aperture.
function display(slice,studio){
 const {visible,targets,width,objects,limits}=slice;
 // Only the offline authoring target is selected here. Live sessions use
 // the profile set by their own transport regardless of artwork metadata.
 const delivery=slice.transport==='zerotier'?zeroTier:file;
 if(!visible||!targets||!targets.actors.length||targets.portals.some(p=>
    !targets.session.actions.some(a=>a.id===p.choice&&a.label===p.label)))
   return failed('reader-targets',1,'Supply a current reader projection with matching actions.');
 const fixtures=visible.lights.map((light,i)=>({id:'visible-'+i,state:'lit',light}));
 const style=studio.style({room:{finish:visible.finish??'wood'},fixtures},slice.overrides);
 const pair=studio.renderPair(visible,style,width,targets,delivery);
 if(!pair.value?.views||pair.findings.some(f=>f.severity==='hold'))return pair;
 const check=auditView(studio,pair,targets,objects,limits,delivery);
 const {views,bearing,freezeKey}=pair.value;
 let {budget}=pair.value;
 let frame={width,height:276,views,actors:targets.actors,portals:targets.portals};
 // RoomView paints numbered choices after the raster. A depth reading
 // at the center of a cabinet can hit its own trim. Only an identical
 // reviewed pair, including point order and current actions, can reuse
 // the original control polygons and its overlay visibility decision.
 const previous=slice.reviewedFrame;
 const matched=!!previous&&previous.width===width&&previous.height===276&&
   equal(previous.actors,targets.actors)&&equal(previous.portals,targets.portals)&&
   previous.views?.length===2&&previous.views.every((v,i)=>v.image===views[i].image&&
     equal(v.points,views[i].points)&&targets.portals.every(p=>v.hits?.some(h=>h.point===p.point)));
 if(matched){
   frame=previous;
   budget=require('../room-build/render/indexed-png.cjs').measure(frame,targets.house,targets.session,delivery);
 }
 const resolved=[],findings=[];
 for(const f of check.findings){
   if(matched&&f.code==='occluded-marker')resolved.push(f);
   else findings.push(f);
 }
 if(!budget.fits)findings.push(issue('oversize',4,'Reduce frame size with all control polygons included.'));
 return {version:1,value:{frame:findings.some(f=>f.severity==='hold')?null:frame,
   bearing,freezeKey,budget,matched,resolved,packets:check.value?.packets??[],fallback:'text-actions'},findings};
}

// A trusted catalog and the independent register are shared by a worker.
// Rehearsals and pin reuse remain separate from live reader projections.
function processRoom(input,register,providers,lib){
 const {id,entry,scene,prior,pilot,observation,projection}=input;
 const frozen=register.rooms[id];
 if(!frozen||frozen.status!=='measured'||(entry&&!sameAuthority(frozen,entry.room,register)))
   return failed('authority-mismatch',3,'Reconcile source samples, reverse contacts and calibrated positions.');
 const plan={version,room:id,sourceRevision:digest(frozen),profiles:input.profiles??[],raster:input.raster};
 const geom=providers.survey.survey(plan,register,input.reviewed);
 if(!geom.value)return geom;
 const findings=[...geom.findings];
 const summary={authority:'unchanged',survey:summarizeSurvey(geom),fitAttempts:0,previous:scene?.revision??null};
 if(!entry){
   findings.push(issue('missing-inventory',3,'Supply reviewed bounds and a local object inventory.'));
   return {version,value:{...summary,kind:'unbuilt'},findings};
 }
 const n=dress(input,lib,providers.stock,providers.stockOptions);
 if(!n.value)return n;
 const {intent,fixed,components,omissions}=n.value,packet=intent.entry.packet;
 summary.dressing={components,omissions};
 const tree=expand(packet.file,packet.context,packet.recipe);
 const observed=observation?runner.observe(intent,observation):null;
 if(observed&&!observed.value)return observed;
 const active=observed?.value.objects.map(m=>m.id);
 findings.push(...n.findings);
 const style=providers.studio.style(input.style??intent.environment,input.styleOverrides??{});
 findings.push(...style.findings);
 if(scene&&!observation&&!input.instruction&&!input.policy&&!input.arrangements&&!input.fixed&&!input.preferred&&!input.refit){
   if(!pinned(scene,entry,lib,tree))return failed('stale-scene',1,'Rebuild from the verified source entry.');
   summary.kind=pilot?'reference':scene.placements.length?'study':'shell';
   summary.placed=scene.placements.length;
   summary.reused=true;
 }else{
   const result=runner.repair(intent,lib,{visible:active,preferred:input.preferred,
     fixed,assess:plan=>checkRelations(plan,components)?(providers.assess?.(plan)??{score:0}):{blocked:true},limit:input.limit});
   summary.fitAttempts=(result.value?.attempts??result.attempts??[]).length;
   if(!result.value){
     findings.push(...result.findings);
     summary.kind='unbuilt';
   }else{
     summary.candidate=result.value;
     try{summary.scene=materialize(result.value.plan,entry.room.outline,lib)}
     catch{return failed('model-hull',2,'Check the fitted mesh against its model dimensions.');}
     summary.placed=result.value.plan.placements.length;
     summary.kind=summary.placed?'candidate':'shell';
   }
 }
 if(summary.kind==='shell')findings.push(issue('shell-only',2,'Resolve missing furniture and source inventory.'));
 if(prior?.holds?.length||prior?.state==='held'){
   summary.sourceHolds=prior.holds;
   findings.push(issue('author-review',1,'Resolve the recorded room-specific sources and observer decisions before promotion.'));
 }
 if(!equal(entry.room.contacts,frozen.contacts)||!equal(entry.room.outline,geom.value.outline))
   findings.push(issue('supplement-review',3,'Reconcile measured outlines and local endpoints with the frozen register.'));
 if(observed){
   const present=new Set(summary.scene?.placements.map(p=>p.id)??[]);
   summary.observed={...observed.value,objects:observed.value.objects.filter(o=>present.has(o.id)),
     offers:observed.value.offers.map(c=>present.has(c.object)?c:{...c,object:null})};
   const sight=providers.survey.visible(geom,observation);
   findings.push(...sight.findings);
   summary.cell=sight.value?.cell??null;
 }
 // A callback can project a newly fitted candidate through the existing
 // game reader. A pre-authorized slice is only valid for its own revision.
 const slice=providers.project?providers.project(input,summary,geom):projection;
 if(providers.project&&!slice)findings.push(issue('projection-held',1,'Await a current authorized view.'));
 if(slice){
   if(!providers.project&&(!scene||!summary.reused||slice.revision!==scene.revision))
      return failed('stale-projection',1,'Request a current projection for the exact scene revision.');
   const rendered=display(slice,providers.studio);
   findings.push(...rendered.findings);
   summary.display=rendered.value;
   if(summary.reused&&pilot&&summary.display?.matched&&summary.display.frame){
     // The legacy reference covers its current reader offers only. A
     // separate, undisplayed transfer is still held for future assembly.
     summary.deferred=[];
     for(let i=findings.length-1;i>=0;i--){
       const f=findings[i];
       if(f.code==='separate-approach'&&geom.value.contacts.some(c=>
          c.token===f.subject&&c.kind!=='cardinal'&&c.aperture===null)){
         summary.deferred.push(...findings.splice(i,1));
       }
     }
   }
 }
 return {version,value:summary,findings};
}

// Backpressure comes from the runner lanes. Workers are created on cache
// misses only, process one room at a time, and share no mutable room state.
function pool(register,options){
 const workers=new Set(),idle=[];
 function start(){
   const w=new Worker(__filename,{workerData:{register,options,mapmaking:1}});
   workers.add(w);
   w.on('error',e=>{workers.delete(w);w.pending?.reject(e);w.pending=null;});
   w.on('exit',()=>{
     workers.delete(w);
     w.pending?.reject(Error('Room worker stopped'));
     const n=idle.indexOf(w);if(n!==-1)idle.splice(n,1);
   });
   w.on('message',result=>{
     const pending=w.pending;
     w.pending=null;idle.push(w);pending.resolve(result);
   });
   return w;
 }
 return {
   execute:({input})=>new Promise((resolve,reject)=>{
     const w=idle.pop()??start();w.pending={resolve,reject};
     try{w.postMessage(input)}catch(e){w.pending=null;idle.push(w);reject(e)}
   }),
   close:()=>Promise.all([...workers].map(w=>w.terminate()))
 };
}
function library(stock,options){
 const result=stock.open(options);
 const lib=result?.value??result;
 if(!lib?.catalog?.models)throw Error('No approved stock catalog');
 return lib;
}
if(!isMainThread&&workerData?.mapmaking===1){
 const lib=library(defaults.stock,workerData.options);
 parentPort.on('message',input=>{
   try{parentPort.postMessage(processRoom(input,workerData.register,{...defaults,stockOptions:workerData.options},lib))}
   catch{parentPort.postMessage(failed('worker-failed',1,'Inspect room adapter and source revision.'))}
 });
}
async function buildBatch(inputs,providers={},options={}){
 const {register,cache,concurrency=2,stockOptions={}}=options;
 if(register?.version!==1||!register.rooms||!Array.isArray(inputs))throw Error('Expected frozen register and room list');
 const custom=Object.keys(providers).length!==0;
 if(custom&&!options.revision)throw Error('External provider revision required');
 const config={...defaults,...providers,stockOptions},lib=library(config.stock,stockOptions);
 const key=digest([renderer,options.revision??null]);
 const jobs=inputs.map(row=>sourceJob(row,register,lib,key,config));
 const workers=!custom&&concurrency>1?pool(register,stockOptions):null;
 try{
   const result=await runner.batch(jobs,workers?.execute??(({input})=>processRoom(input,register,config,lib)),{cache,concurrency});
   const {rows,queue,rebuilt,reused,reviews}=result.value;
   const count=fn=>rows.filter(fn).length;
   const summary={rooms:rows.length,rebuilt,reused,reviewGroups:queue.length,newReviews:reviews.length,
     held:count(r=>r.held),matchedSources:count(r=>r.result.value?.authority==='unchanged'),
     attempts:rows.reduce((sum,r)=>sum+(r.cached?0:r.result.value?.fitAttempts??0),0),
     priorScenes:count(r=>r.result.value?.reused),dispositions:{}};
   for(const r of rows){
     const k=r.result.value?.kind??'held';
     summary.dispositions[k]=(summary.dispositions[k]||0)+1;
   }
   result.value.summary=summary;
   return result;
 }finally{await workers?.close()}
}
module.exports={buildBatch,display,sameAuthority,renderer,disk:runner.disk};
if(isMainThread&&require.main===module){
 const dir=path.resolve('private/mapmaking/v1/root');
 const data=JSON.parse(fs.readFileSync(path.join(dir,'inputs.json'),'utf8'));
 buildBatch(data.inputs,{}, {register:data.register,cache:runner.disk(path.join(dir,'cache'))}).then(result=>{
   const p=path.join(dir,'candidates.json');
   fs.writeFileSync(p+'.tmp',JSON.stringify(result.value),{mode:0o600});
   fs.renameSync(p+'.tmp',p);
   console.log(result.value.summary);
 });
}
