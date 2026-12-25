'use strict';
// node campaign/spell-build/run.cjs [new-evidence-directory]
// Without an output directory the run is read-only. Never replace a receipt.
const start=performance.now();
const {compile,register,sha}=require('./compile.cjs');
const {audit}=require('./audit.cjs');
const {join,resolve,relative}=require('node:path');
const fs=require('node:fs');
const root=resolve(__dirname,'../..');
function run(destination,review){
  const dir=destination&&resolve(destination);
  const files=['catalog.ndjson','report.json'];
  if(dir&&files.some(name=>fs.existsSync(join(dir,name))))throw Error('Use a fresh evidence directory.');
  const ready=performance.now();
  const compiled=compile();
  const joined=performance.now();
  const host=register(compiled);
  const bound=performance.now();
  const result=audit(compiled.records);
  const done=performance.now();
  if(host.registered+host.native+result.heldIds.length!==result.total)throw Error('Binding count mismatch');
  const elapsed=(t,u)=>Math.round((u-t)*1000)/1000;
  const timesMs={load:elapsed(start,ready),compile:elapsed(ready,joined),register:elapsed(joined,bound),
    audit:elapsed(bound,done),total:elapsed(start,done)};
  const families={},drafts={},needsReview=[],unresolved={};
  for(const r of compiled.records){
    if(r.definition)(families[r.definition.template]??=[]).push(r.id);
    if(r.draft)(drafts[r.draft.family]??=[]).push(r.id);
    if(r.world.unresolved.length)needsReview.push(r.id);
    for(const key of r.world.unresolved)(unresolved[key]??=[]).push(r.id);
  }
  const text=compiled.records.map(r=>JSON.stringify(r)).join('\n')+'\n';
  const sources={};
  for(const path of Object.keys(require.cache).sort()){
    const key=relative(root,path);
    if(key.startsWith('campaign/')||key.startsWith('game/'))sources[key]=sha(fs.readFileSync(path));
  }
  const report={schema:1,engine:'host spell registration',node:process.version,
    inputs:compiled.inputs,sources,catalogSha256:sha(text),timesMs,host,...result,
    families,drafts,world:{needsReview,unresolved,hooks:compiled.hooks}};
  const artifacts=review?review(compiled.records,report):{};
  if(dir){
    const extra=Object.entries(artifacts);
    if(extra.some(([name])=>!/^[a-z0-9-]+\.(csv|json)$/.test(name)||files.includes(name)||
        fs.existsSync(join(dir,name))))throw Error('Invalid or existing review file');
    fs.mkdirSync(dir,{recursive:true});
    fs.writeFileSync(join(dir,files[0]),text,{flag:'wx'});
    fs.writeFileSync(join(dir,files[1]),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
    for(const [name,value] of extra)fs.writeFileSync(join(dir,name),value,{flag:'wx'});
  }
  const counts=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,v.length]));
  console.log(JSON.stringify({total:result.total,routes:result.byRoute,missing:result.missingIds,
    levels:result.byLevel.map(r=>r.byRoute),host,timesMs,families:counts(families),
    drafts:counts(drafts),worldReview:needsReview.length,worldHooks:Object.keys(compiled.hooks).length,
    sha256:report.catalogSha256},null,2));
}
if(require.main===module)run(process.argv[2]);
module.exports={run};
