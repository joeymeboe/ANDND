'use strict';
// Compare changed painted streams with full, previously recorded loadouts.
// Input and renderer drift stay visible even when no gear stream has changed.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {parseArgs}=require('node:util'),A=require('node:assert/strict');
const {digest,verify,full,latest,runs,relative,read}=require('./gear-proof.cjs');
const {prepare}=require('./gear-webgl.cjs');
function snapshot(){
 const file=require.resolve('../../game/hero-assets.js'),source=fs.readFileSync(file);
 // Read once, so an old require cache cannot supply meshes for a new digest.
 const assets=vm.runInNewContext(source.toString()+'\n;HeroAssets',{}),gear={};
 let faces;
 assets.install({
   style(key,cloth,make){
     if(!key.startsWith('#'))return;
     const id=key.slice(1),row=assets.gear[id];
     A(row&&!Object.hasOwn(gear,id),'Invalid range '+id);
     faces=[];make();A(faces.length,'Empty range '+id);
     gear[id]={family:row.family,hash:digest(JSON.stringify([row,cloth,faces]))};
   },
   face(...args){faces.push(args)}
 });
 A.deepEqual(Object.keys(gear).sort(),Object.keys(assets.gear).sort());
 return {v:1,registry:digest(source),gear};
}
function compare(before,after,proof){
 A(before.v===1&&after.v===1&&before.registry===proof.registry,'Need matching prior registry and full gear capture');
 const roles=proof.visibility.rows;
 A((proof.mode===undefined||proof.mode==='full')&&!proof.family&&roles.length===2&&
   roles[0].role==='rogue'&&roles[1].role==='fighter','Use both loadouts from --webgl --capture without a filter');
 const changes=[],commands=new Set();
 const ids=new Set([...Object.keys(before.gear),...Object.keys(after.gear)]);
 for(const id of [...ids].sort()){
   const prev=before.gear[id],next=after.gear[id];
   if(prev?.hash===next?.hash&&prev?.family===next?.family)continue;
   const family=next?.family??prev.family;
   const status=!next?'removed':!prev?'added':'changed';
   const hits=next?roles.filter(r=>r.parts.some(p=>p.id.startsWith('#')&&p.family===family)):[];
   const examples=hits.map(r=>({role:r.role,exact:r.parts.some(p=>p.id==='#'+id&&p.family===family)}));
   const coverage=!hits.length?'unrepresented':examples.some(e=>e.exact)?'exact':'family only';
   if(hits.length)commands.add('node tests/automation-gear.cjs --webgl --family '+family);
   changes.push({id,status,family,coverage,examples});
 }
 return {changes,commands:[...commands],needsIndividualReview:changes.filter(c=>c.coverage!=='exact').map(c=>c.id)};
}
function historical(before,proof){
 const dir=path.dirname(path.resolve(before));
 const inRuns=path.dirname(dir)===runs;
 const file=path.resolve(proof||path.join(inRuns?dir:path.dirname(runs),'gear.json'));
 if(inRuns||path.dirname(path.dirname(file))===runs){
   A(file===path.join(dir,'gear.json')&&path.basename(before)==='catalog.json','Use catalog and proof from the same run');
   return full(dir);
 }
 // Old captures have no mode marker. Keep these explicit, pin the original
 // reviewed files when present and always report the missing probe identity.
 const catalogBytes=read(before),proofBytes=read(file);
 const catalog=JSON.parse(catalogBytes),report=JSON.parse(proofBytes);
 const namedFilter=report.visibility?.rows.some(row=>row.parts.some(part=>path.basename(file)==='gear-'+part.family+'.json'));
 A(!Object.hasOwn(report,'mode')&&!Object.hasOwn(report,'family')&&!report.filter&&file.endsWith('.json')&&
   !namedFilter,'Use a complete, unfiltered gear bundle');
 const image=file.slice(0,-5)+'.png',png=read(image);
 const original=path.dirname(runs);
 if(file===path.join(original,'gear.json')){
   const pins=read(path.join(original,'files.sha256')).toString().split('\n');
   for(const [name,bytes] of [['catalog.json',catalogBytes],['gear.json',proofBytes],['gear.png',png]]){
     A(pins.includes(digest(bytes)+'  '+relative(path.join(original,name))),'Historical gear digest mismatch for '+name);
   }
 }
 verify(catalog,{...report,mode:'full',family:null},png,true);
 return {catalog,report,run:null,image:relative(image)};
}
function inspect({catalog,report,run,image},current,identity){
 const result=compare(catalog,current,report),stale=[];
 if(current.registry!==catalog.registry)stale.push('registry');
 if(!identity)stale.push('render-inputs-unverified');
 else{
   if(identity.host!==report.host)stale.push('render-host');
   if(identity.probe!==report.probe)stale.push('probe');
 }
 if(!run)stale.push('legacy');
 const review=report.visibility.review;
 return {...result,run,image,review,stale,
   visualReviewRequired:!!(result.changes.length||stale.length||review.length)};
}
function prior(current,identity,root=runs){
 const empty={run:null,image:null,review:[],changes:0,needsIndividualReview:[],commands:[],stale:[]};
 try{
   const evidence=latest(root);
   if(!evidence)return {...empty,state:'missing'};
   const {changes,visualReviewRequired,...info}=inspect(evidence,current,identity);
   return {...info,state:info.stale.length||changes.length?'stale':'current',changes:changes.length};
 }catch(e){return {...empty,state:'invalid',error:e.message.split('\n')[0]}}
}
function main(){
 const {values:{before,proof,run,latest:useLatest},tokens}=parseArgs({tokens:true,options:{
   before:{type:'string'},proof:{type:'string'},run:{type:'string'},latest:{type:'boolean'}
 }});
 A(new Set(tokens.map(t=>t.name)).size===tokens.length,'Pass each option once');
 const current=snapshot();
 if(!tokens.length)return current;
 A([before,run,useLatest].filter(Boolean).length===1&&(!proof||before)&&
   [before,proof,run].every(v=>v===undefined||v.trim()),'Use --latest, --run DIR or --before FILE [--proof FILE]');
 const evidence=run?full(run):before?historical(before,proof):latest();
 A(evidence,'No full gear evidence. Run node tests/automation-gear.cjs --webgl --capture');
 let identity;
 try{identity=prepare().identity}catch(e){
   // The old evidence can still identify affected families. Never claim the
   // current host is covered if its generated assets or rig fail verification.
   return {...inspect(evidence,current,null),error:e.message.split('\n')[0]};
 }
 A(identity.registry===current.registry,'Gear registry changed during comparison');
 return inspect(evidence,current,identity);
}
if(require.main===module){
 try{console.log(JSON.stringify(main(),null,2))}
 catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={snapshot,compare,historical,inspect,prior};
