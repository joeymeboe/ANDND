'use strict';
// Reconstruct the approved client, worker, runtime and desktop in memory.
// This path neither writes pins nor opens player storage.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {hash,digest}=require('../../campaign/offline/sync/common.cjs');
const read=p=>fs.readFileSync(p,'utf8');
const dir='private/release160/',prev='private/release159/';
const client=['game/minimap.js','game/session-ui.js','game/object-session.js','game/house-offline.js','game/waypoint-tree.js'];
const shell=['game/waypoint-tree.js','campaign/offline/worker.js'];
const reader='campaign/room-walk.cjs';
const phone='campaign/offline/sync/phone.cjs';
function pinned(file,pin){
 const raw=read(file);assert.equal(hash(raw),pin,file);return JSON.parse(raw);
}
function reverse(source,current,prior,file){
 assert.equal(source.split(current).length,2,file);
 return source.replace(current,()=>prior);
}
function main(){
 assert.equal(process.env.ANDND_AUDIT_53,'1');
 const signed=pinned(prev+'review/signed.json','ebe2743a57b9e36cecdb0aa89d069b022a6a7331836db3784cec44d8bf3d0f1f');
 const build=pinned(prev+'review/build.json',signed.build);
 const catalog=prev+'desktop/candidate.json',prior=pinned(catalog,build.proofs[catalog]);
 const {html,worker,receipt}=require('../../campaign/offline/release/candidate.cjs').assemble();
 const {inventory,artifacts}=receipt;
 assert.equal(artifacts.generation,prior.artifacts.generation);
 assert.deepEqual(Object.keys(inventory),Object.keys(prior.inventory));
 const changes=Object.keys(inventory).filter(k=>inventory[k]!==prior.inventory[k]);
 assert.deepEqual(changes,[reader]);
 assert.equal(digest(prior.inventory),signed.desktop);
 const files={};
 const before=file=>read(dir+'before/'+file);
 for(const file of ['game/build.cjs','campaign/offline/build-worker.cjs','game/room-travel.js'])
  assert.equal(hash(read(file)),hash(before(file)),file);
 const pins=JSON.parse(before('campaign/offline/runtime/reader53.json'));
 files[reader]=hash(read(reader));
 assert.equal(files[reader],inventory[reader]);
 assert.equal(hash(before(reader)),prior.inventory[reader]);
 pins[reader].sha256=files[reader];
 assert.deepEqual(pins,JSON.parse(read('campaign/offline/runtime/reader53.json')));
 function restore(source,file){
  const current=read(file);
  files[file]=hash(current);
  return reverse(source,current,before(file),file);
 }
 let page=reverse(html,'ANDND · 0.160','ANDND · 0.159','version');
 for(const file of client)page=restore(page,file);
 assert.equal(hash(page),signed.html,'Unexpected client delta');
 const bundle=require('../../campaign/offline/runtime/bundle.cjs');
 const graph=bundle.graph(),runtime=bundle.assemble(graph);
 assert.equal(hash(runtime),artifacts.runtime);
 assert.equal(hash(graph.sources.get(phone)),hash(read(phone)));
 files[phone]=hash(read(phone));
 graph.sources.set(phone,before(phone));
 assert.equal(hash(graph.sources.get(reader)),files[reader]);
 graph.sources.set(reader,before(reader));
 const last=bundle.assemble(graph);
 assert.equal(hash(last),prior.artifacts.runtime,'Unexpected runtime delta');
 let script=reverse(worker,runtime,last,'runtime');
 script=reverse(script,artifacts.runtime,prior.artifacts.runtime,'runtime hash');
 for(const file of shell)script=restore(script,file);
 assert.equal(hash(script),signed.worker,'Unexpected worker delta');
 const result={artifacts,prior:prior.artifacts,files,changes};
 fs.writeFileSync(dir+'delta.json',JSON.stringify(result,null,2)+'\n',{mode:0o600});
 console.log({changes,artifacts});
}
if(require.main===module)main();

