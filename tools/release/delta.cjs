'use strict';
// Compare the approved APK and desktop to the exact candidate that will be
// reviewed. The gate's full source fingerprint also covers client-only code.
const assert=require('node:assert/strict');
const {hash,digest}=require('../../campaign/offline/sync/common.cjs');
const fs=require('node:fs');
const {context,names,write,read,json}=require('./prep-common.cjs');
const reader='campaign/offline/runtime/reader53.json';
function snapshot(){
 // Service selection changes after approval and has its own before/after pins.
 const sources={};
 function walk(dir){
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
   const file=dir+'/'+entry.name;
   if(entry.isDirectory()){
    if(!['node_modules','__pycache__','.git'].includes(entry.name))walk(file);
   }else if(/\.(?:[cm]?js|ts|css|html|py|json|notes|wasm|svg|bin|ttf)$/.test(file))sources[file]=hash(read(file));
  }
 }
 walk('game');walk('campaign');
 return {sources,reader53:json(reader)};
}
function priorSources(plan){
 if(plan.prior===161)return json('private/release-pipeline/baseline/161.json','2331a9c9b1454c0d41c9d3d3b0feb496226f89978115bfd69cac5d2bd1d9db1a');
 const dir='private/release'+plan.prior+'/',file=dir+'delta.json';
 const signed=json(dir+'review/signed.json',plan.priorSigned);
 const pin=json(dir+'review/build.json',signed.build).proofs[file];
 assert(pin,'Missing approved source baseline');
 return json(file,pin);
}
function scope(before,after,changes,inputs){
 const {sources,reader53}=after;
 const files={};
 for(const file of [...new Set([...Object.keys(before.sources),...Object.keys(sources)])].sort()){
  if(before.sources[file]!==sources[file])files[file]=sources[file]??null;
 }
 assert(!Object.hasOwn(files,'campaign/offline/runtime/reader41.json'),'Original reader changed');
 const expected=structuredClone(before.reader53),original=json('campaign/offline/runtime/reader41.json');
 for(const id of changes){
  assert.equal(files[id],inputs[id],id);
  if(Object.hasOwn(original,id)||Object.hasOwn(expected,id)){
   assert(id!=='campaign/session-desktop40.cjs','Session bridge requires separate review');
   expected[id]={before:original[id]??null,sha256:inputs[id]};
  }
 }
 assert.deepEqual(reader53,expected,'Reader changes outside changed desktop scope');
 return {files,sourceChanges:Object.keys(files),sources,reader53};
}
function compare({base,plan,stamp},{html,worker,receipt}){
 const {inventory,artifacts,inputs}=receipt,prior=base.receipt;
 assert.equal(artifacts.generation,prior.artifacts.generation,'Content migration requires separate review');
 assert.equal(digest(inventory),artifacts.desktop);
 assert.deepEqual(Object.keys(inventory),Object.keys(prior.inventory),'Desktop membership changed');
 assert.deepEqual(Object.keys(inputs),Object.keys(prior.inputs),'Input membership changed');
 const changes=Object.keys(inventory).filter(k=>inventory[k]!==prior.inventory[k]);
 const desktopInputs=Object.fromEntries(Object.entries(inputs).filter(([k,v])=>v!==prior.inputs[k]));
 assert.deepEqual(Object.keys(desktopInputs),changes,'Reader and desktop changes disagree');
 assert(html.includes('ANDND · '+plan.version)&&base.assets[names[0]].includes('ANDND · 0.'+plan.prior));
 for(const [i,body] of [html,worker].entries())assert.equal(hash(body),artifacts[names[i]]);
 assert(worker.includes('const loadingBuild="'+artifacts.runtime+'"'));
 const assetChanges=names.filter(k=>hash(base.assets[k])!==artifacts[k]);
 const clientChanged=hash(html.replace('ANDND · '+plan.version,'ANDND · 0.'+plan.prior))!==prior.artifacts[names[0]];
 return {...scope(priorSources(plan),snapshot(),changes,inputs),artifacts,prior:prior.artifacts,changes,assetChanges,clientChanged,
  runtimeChanged:artifacts.runtime!==prior.artifacts.runtime,inputs:plan.inputs,plan:stamp};
}
if(require.main===module){
 assert.equal(process.argv.length,3);
 const ctx=context(process.argv[2]);
 const result=compare(ctx,require('../../campaign/offline/release/candidate.cjs').assemble());
 write(ctx.dir+'delta.json',result);
 console.log(JSON.stringify({changes:result.sourceChanges,assets:result.assetChanges}));
}
module.exports={compare,snapshot,scope,priorSources};
