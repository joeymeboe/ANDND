'use strict';
// Reconstruct the approved client, worker, runtime and desktop in memory.
// This path neither writes pins nor opens player storage.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {hash,digest}=require('../../campaign/offline/sync/common.cjs');
const read=p=>fs.readFileSync(p,'utf8');
const dir='private/release161/',prev='private/release160/';
const client=['game/minimap.js','game/session-ui.js','game/house-offline.js','game/waypoint-tree.js'];
const shell=['game/waypoint-tree.js','campaign/offline/worker.js'];
const readers=['campaign/connected-floors.cjs','campaign/room-walk.cjs','campaign/unified-route.cjs'];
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
 const signed=pinned(prev+'review/signed.json','b6499e5e57e69abdf09c7a352f32cfe9d182661da4865bd580b96dbbff835280');
 const build=pinned(prev+'review/build.json',signed.build);
 const catalog=prev+'desktop/candidate.json',prior=pinned(catalog,build.proofs[catalog]);
 const {html,worker,receipt}=require('../../campaign/offline/release/candidate.cjs').assemble();
 const {inventory,artifacts}=receipt;
 assert.equal(artifacts.generation,prior.artifacts.generation);
 assert.deepEqual(Object.keys(inventory),Object.keys(prior.inventory));
 const changes=Object.keys(inventory).filter(k=>inventory[k]!==prior.inventory[k]);
 assert.deepEqual(changes,readers);
 assert.equal(digest(prior.inventory),signed.desktop);
 const files={};
 const before=file=>read(dir+'before/'+file);
 for(const file of [phone,'game/tactics-map.js','game/room-travel.js'])
  assert.equal(hash(read(file)),hash(before(file)),file);
 const pins=JSON.parse(before('campaign/offline/runtime/reader53.json'));
 for(const reader of readers){
 files[reader]=hash(read(reader));
 assert.equal(files[reader],inventory[reader]);
 assert.equal(hash(before(reader)),prior.inventory[reader]);
 pins[reader]={before:require('../../campaign/offline/runtime/reader41.json')[reader]??null,sha256:files[reader]};
 }
 assert.deepEqual(pins,JSON.parse(read('campaign/offline/runtime/reader53.json')));
 function restore(source,file){
  const current=read(file);
  files[file]=hash(current);
  return reverse(source,current,before(file),file);
 }
 const helper='game/route-tree-source.cjs',route=require('../../game/route-tree-source.cjs')();
 assert.equal(hash(route),'d5274fb4b3c8329941e963a39144f9302bab2833ee0441d37e18573e090dbed9');
 const chunk=route+'\n;\n';
 const ui='game/build.cjs',wk='campaign/offline/build-worker.cjs';
 for(const file of [ui,wk,helper])files[file]=hash(read(file));
 const builder=read(ui).replace(" if(name==='route-tree')return require('./route-tree-source.cjs')();\n",'').replace("'route-tree',",'');
 assert.equal(hash(builder),hash(before(ui)));
 assert.equal(hash(read(wk).replace("require('../../game/route-tree-source.cjs')(),",'')),hash(before(wk)));
 let page=reverse(reverse(html,chunk,'',helper),'ANDND · 0.161','ANDND · 0.160','version');
 for(const file of client)page=restore(page,file);
 assert.equal(hash(page),signed.html,'Unexpected client delta');
 const bundle=require('../../campaign/offline/runtime/bundle.cjs');
 const graph=bundle.graph(),runtime=bundle.assemble(graph);
 assert.equal(hash(runtime),artifacts.runtime);
 assert.equal(hash(graph.sources.get(phone)),hash(read(phone)));
 files[phone]=hash(read(phone));
 graph.sources.set(phone,before(phone));
 for(const reader of readers){
 assert.equal(hash(graph.sources.get(reader)),files[reader]);
 graph.sources.set(reader,before(reader));
 }
 const last=bundle.assemble(graph);
 assert.equal(hash(last),prior.artifacts.runtime,'Unexpected runtime delta');
 let script=reverse(worker,runtime,last,'runtime');
 script=reverse(script,artifacts.runtime,prior.artifacts.runtime,'runtime hash');
 script=reverse(script,chunk,'',helper);
 for(const file of shell)script=restore(script,file);
 assert.equal(hash(script),signed.worker,'Unexpected worker delta');
 const result={artifacts,prior:prior.artifacts,files,changes};
 fs.writeFileSync(dir+'delta.json',JSON.stringify(result,null,2)+'\n',{mode:0o600});
 console.log({changes,artifacts});
}
if(require.main===module)main();

