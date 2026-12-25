'use strict';
// Reconstruct the approved client, worker, runtime and desktop in memory.
// This path neither writes pins nor opens player storage.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {hash,digest}=require('../../campaign/offline/sync/common.cjs');
const read=p=>fs.readFileSync(p,'utf8');
const dir='private/release159/',prev='private/release158/',old='private/zerotier44/release157a/';
const modules=['campaign/room-walk.cjs','campaign/shared-world/projection.cjs',
  'campaign/unified-route.cjs'];
const client=['game/minimap.js'],workerFile='campaign/offline/worker.js';
function pinned(file,pin){
 const raw=read(file);assert.equal(hash(raw),pin,file);return JSON.parse(raw);
}
function reverse(source,current,prior,file){
 assert.equal(source.split(current).length,2,file);
 return source.replace(current,()=>prior);
}
function main(){
 assert.equal(process.env.ANDND_AUDIT_53,'1');
 const signed=pinned(prev+'review/signed.json','e8b0ac3e4c9519372c34f814369aed8c33979beec15b0e043bd649d5f5d2ea00');
 const build=pinned(prev+'review/build.json',signed.build);
 const catalog=prev+'desktop/candidate.json',prior=pinned(catalog,build.proofs[catalog]);
 const {html,worker,receipt}=require('../../campaign/offline/release/candidate.cjs').assemble();
 const {inventory,artifacts}=receipt;
 assert.equal(artifacts.generation,prior.artifacts.generation);
 assert.deepEqual(Object.keys(inventory),Object.keys(prior.inventory));
 const changes=Object.keys(inventory).filter(k=>inventory[k]!==prior.inventory[k]);
 assert(changes.length&&changes.every(k=>modules.includes(k)),'Unexpected reader changes '+changes.join(' '));
 const pins=JSON.parse(read(dir+'prior/reader53.json')),original=require('../../campaign/offline/runtime/reader41.json');
 const files={};
 for(const file of changes){
  assert.equal(hash(read(old+file)),prior.inventory[file]);
  assert.equal(hash(read(file)),inventory[file],file);
  pins[file]={before:original[file]??null,sha256:inventory[file]};
  files[file]=inventory[file];
 }
 assert.deepEqual(JSON.parse(read('campaign/offline/runtime/reader53.json')),pins);
 assert.equal(digest(prior.inventory),signed.desktop);
 const helper='game/waypoint-tree.js',moduleText=read(helper)+'\n;\n';
 files[helper]=hash(read(helper));
 for(const file of ['game/build.cjs','campaign/offline/build-worker.cjs']){
  const current=read(file),priorBuilder=read(dir+'prior/'+file.split('/').at(-1));
  const strip=file==='game/build.cjs'?",'waypoint-tree'":"read('../../game/waypoint-tree.js'),";
  assert.equal(hash(current.replace(strip,'')),hash(priorBuilder),file);
  files[file]=hash(current);
 }
 let page=reverse(reverse(html,moduleText,'',helper),'ANDND · 0.159','ANDND · 0.158','version');
 for(const file of client){
  const source=read(file);files[file]=hash(source);
  page=reverse(page,source,read(dir+'prior/'+file.slice(5)),file);
 }
 assert.equal(hash(page),signed.html,'Unexpected client delta');
 const bundle=require('../../campaign/offline/runtime/bundle.cjs');
 const graph=bundle.graph(),runtime=bundle.assemble(graph);
 assert.equal(hash(runtime),artifacts.runtime);
 for(const file of changes){
  assert.equal(hash(graph.sources.get(file)),inventory[file],file);
  graph.sources.set(file,read(old+file));
 }
 const last=bundle.assemble(graph);
 assert.equal(hash(last),prior.artifacts.runtime,'Unexpected runtime delta');
 let script=reverse(worker,runtime,last,'runtime');
 script=reverse(script,artifacts.runtime,prior.artifacts.runtime,'runtime hash');
 script=reverse(script,moduleText,'',helper);
 script=reverse(script,read(workerFile),read(dir+'prior/'+workerFile),'worker');
 files[workerFile]=hash(read(workerFile));
 assert.equal(hash(script),signed.worker,'Unexpected worker delta');
 const result={artifacts,prior:prior.artifacts,changes,files};
 fs.writeFileSync(dir+'delta.json',JSON.stringify(result,null,2)+'\n',{mode:0o600});
 console.log({changes,artifacts});
}
if(require.main===module)main();
module.exports={modules};
