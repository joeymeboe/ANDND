'use strict';
// node campaign/character-build/run.cjs [new-evidence-directory]
// Default is read only. No character, save or network connection is needed.
const start=performance.now();
const {createHash}=require('node:crypto');
const {resolve,relative,join}=require('node:path');
const fs=require('node:fs');
const {collect,bind}=require('./engine.cjs');
const {branches}=require('./index.cjs');
const {audit}=require('./audit.cjs');
const {check}=require('./validate.cjs');
const root=resolve(__dirname,'../..');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const duration=(a,b)=>Math.round((b-a)*1000)/1000;
function inputs(){
  const hashes={};
  // The runtime bundles browser scripts with fs instead of require().
  // Include the public inputs which the source readers open the same way.
  const files=['ROADMAP.md','evidence/production/spells/1.6/r3/lists.json',
    'evidence/production/death-house/roster43.md','evidence/production/classes44/verified.md',
    'evidence/production/classes44/inputs.sha256','campaign/dm-spell-sources.json',
    'campaign/dm-spell-printings.json'];
  const scripts=['spell-data','spell-practice','dm-rules','player-content','characters',
    'creator-origins','tarocchi-deck44','pugilist44','mastermind44','expanded-classes44',
    'advancement44','creator-classes','creator-gear','creator-rules','creator-martial43',
    'creator-caster43','creator-spells43','creator-growth43','creator-combat43','creator-casting43',
    'tarocchi-combat44','hound44','poker44','tactics-map','tactics','square-map','square',
    'area','area-dm','dm-narrator','area-play','dm-tactics','area-store','dm-link','house-choices43'];
  for(const file of [...files,...scripts.map(name=>'game/'+name+'.js')])
    hashes[file]=sha(fs.readFileSync(join(root,file)));
  for(const path of Object.keys(require.cache).sort()){
    const key=relative(root,path);
    if(/^(campaign|game|evidence\/production)\//.test(key))
      hashes[key]=sha(fs.readFileSync(path));
  }
  return hashes;
}
function write(dest,files){
  const path=resolve(dest);
  fs.mkdirSync(path,{recursive:true});
  check(fs.readdirSync(path).length===0,'use a fresh output directory');
  const sums=Object.entries(files).map(([id,text])=>sha(text)+'  '+id).join('\n')+'\n';
  for(const [id,text] of Object.entries({...files,'SHA256SUMS':sums}))
    fs.writeFileSync(join(path,id),text,{flag:'wx'});
}
function run(destination,verify){
  const ready=performance.now();
  const selection=collect(branches);
  const compiled=performance.now();
  const registry=bind(selection);
  const bound=performance.now();
  const result=audit(registry);
  const end=performance.now();
  const timesMs={load:duration(start,ready),compile:duration(ready,compiled),
    bind:duration(compiled,bound),audit:duration(bound,end),total:duration(start,end)};
  const catalog=registry.rows.map(row=>JSON.stringify(row)).join('\n')+'\n';
  const report={schema:1,engine:'character rule previews',node:process.version,
    catalogSha256:sha(catalog),inputs:inputs(),timesMs,...result};
  const files={'catalog.ndjson':catalog,'report.json':JSON.stringify(report,null,2)+'\n'};
  if(verify)files['checks.json']=JSON.stringify(verify(registry,report),null,2)+'\n';
  if(destination)write(destination,files);
  return report;
}
function main(){
  const args=process.argv.slice(2);
  check(args.length<=1&&(!args.length||!args[0].startsWith('-')),'usage: node campaign/character-build/run.cjs [fresh-directory]');
  const r=run(args[0]);
  console.log(JSON.stringify({total:r.total,routes:r.routes,timesMs:r.timesMs,
    byKind:Object.fromEntries(Object.entries(r.kinds).map(([k,v])=>[k,v.routes])),
    spellRoutes:r.spells.totals,partial:r.restricted.length,gaps:r.gaps,catalogSha256:r.catalogSha256},null,2));
}
if(require.main===module)main();
module.exports={run};
