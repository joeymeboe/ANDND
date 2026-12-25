'use strict';
// Build the reviewed reader and desktop in isolation. No deployment inheritance,
// installation selection, TLS, device access, live state or output directory.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../..');
const {hash,digest}=require('../sync/common.cjs');
const gate=require('../../../tools/architecture_audit/guidance/gate.cjs');
const bundle=require('../runtime/bundle.cjs');
const pack=require('../pack/index.cjs');
const extras=`ask-dm47 chatgpt-auth47 chatgpt-store47 chatgpt-stream47 chatgpt47
content-packs/compat content-packs/transfer dm-desktop dm-host dm-openai dm-usage
dm-reasoning/answer-language dm-reasoning/answer dm-reasoning/evidence-core
dm-reasoning/evidence-native dm-reasoning/evidence offline/pack/format offline/pack/index
offline/pack/read offline/pack/worker offline/sync/common offline/sync/desktop offline/sync/engine
offline/sync/snapshots offline/sync/sqlite offline/transport party73-sync session-journal40
session-rule-preferences session-zero44 zero-updates45`.split(/\s+/).map(x=>'campaign/'+x+'.cjs');
extras.push('game/content-packs/compat.js');
function source(id){
 assert(/^(?:game|campaign)\/[\w/-]+\.(?:js|cjs|json)$/.test(id)&&!id.includes('private'));
 const file=path.join(root,id);
 assert.equal(fs.realpathSync(file),file);
 const m=fs.lstatSync(file);assert(m.isFile()&&m.nlink===1&&m.uid===process.getuid());
 return fs.readFileSync(file,'utf8');
}
// Mirror the managed directory layout only in the disposable tree.
// Never consult a running unit or resolve a path under the real service.
const entryRoots=Object.freeze({
 'campaign/session-zero44.cjs':1,'campaign/session-desktop40.cjs':2,'campaign/dm-desktop.cjs':1
});
function staged(id,text){
 if(!Object.hasOwn(entryRoots,id))return text;
 const needle="path.resolve(__dirname,'../private",target="path.resolve(__dirname,'../../..";
 assert.equal(text.split(needle).length,entryRoots[id]+1);
 const body=text.replaceAll(needle,target);
 assert.equal(body.replaceAll(target,needle),text);
 if(id==='campaign/session-desktop40.cjs'){
  const marker='// The Android document bridge';
  assert(text.includes(marker)&&text.split(marker)[0]===body.split(marker)[0]);
 }
 return body;
}
function assemble(){
 gate.requireGate('assembly');gate.requireGate('worker');
 const graph=bundle.graph(),desktop=new Map(),inputs={};
 const ids=new Set([...Object.keys(require('../runtime/reader41.json')),...Object.keys(require('../runtime/reader53.json'))]);
 const adapters=bundle.adapters;
 for(const id of [...new Set([...ids,...extras])].sort()){
  if(Object.hasOwn(adapters,id))continue;
  const raw=source(id);inputs[id]=hash(raw);
  desktop.set(id,staged(id,ids.has(id)?bundle.reviewedSource(id):raw));
 }
 for(const id of graph.omitted)assert(!desktop.has(id),'Unreviewed worker dependency '+id);
 const payload=pack.compile();
 pack.open(payload.bytes,payload.manifest);
 // Project the same typed records at both ends. The desktop serves the
 // checked bytes as supplied, without any dependency on an authoring tree.
 desktop.set('campaign/offline/pack/content.bin',Buffer.from(payload.bytes));
 desktop.set('campaign/offline/pack/content.json',JSON.stringify(payload.manifest));
 desktop.set('campaign/offline/pack/compile.cjs',`'use strict';
const fs=require('node:fs'),path=require('node:path'),{open}=require('./read.cjs');
function compile(){
 const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'content.json'),'utf8'));
 const bytes=fs.readFileSync(path.join(__dirname,'content.bin'));
 open(bytes,manifest);return {manifest,bytes};
}
module.exports={compile};
`);
 desktop.set('campaign/offline/pack/bindings.cjs',`'use strict';
const {manifest,bytes}=require('./compile.cjs').compile();
module.exports=require('./worker.cjs').bind(require('./read.cjs').open(bytes,manifest));
`);
 for(const [id,key] of Object.entries(adapters)){
  const relative=path.posix.relative(path.posix.dirname(id),'campaign/offline/pack/bindings.cjs');
  desktop.set(id,"'use strict';\nmodule.exports=require('./"+relative+"')."+key+";\n");
 }
 const html=require('../../../game/build.cjs').assemble(),worker=require('../build-worker.cjs').build();
 const runtime=bundle.assemble(graph);assert(worker.includes(runtime));
 const inventory=Object.fromEntries([...desktop].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([id,body])=>[id,hash(body)]));
 const artifacts={'ANDND-Play.html':hash(html),'house-worker.js':hash(worker),desktop:digest(inventory),
  runtime:hash(runtime),generation:payload.manifest.generation};
 return {html,worker,desktop,receipt:{artifacts,inputs,inventory,payload:digest(artifacts),signed:false,selected:false}};
}
async function isolated(inspect){
 const candidate=assemble(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-candidate-'));
 const isolatedRoot=path.join(dir,'private'),tree=path.join(isolatedRoot,'zerotier44','disposable');
 const directory=path.join(isolatedRoot,'phone-campaigns');
 assert.equal(path.resolve(tree,'campaign','../../..'),isolatedRoot);
 try{
  for(const [id,body] of candidate.desktop){
   const dest=path.join(tree,id);assert(dest.startsWith(tree+path.sep));
   fs.mkdirSync(path.dirname(dest),{recursive:true,mode:0o700});
   fs.writeFileSync(dest,body,{mode:0o600,flag:'wx'});
  }
  const verify=()=>{
   for(const [id,h] of Object.entries(candidate.receipt.inventory)){
    const p=path.join(tree,id);assert.equal(fs.realpathSync(p),p);assert.equal(hash(fs.readFileSync(p)),h);
   }
  };
  verify();
  const result=await inspect({tree,directory,receipt:candidate.receipt});
  verify();
  for(const forbidden of ['updates','phone-content','phone-expeditions','dm-usage'])
    assert(!fs.existsSync(path.join(isolatedRoot,forbidden)));
  assert.deepEqual(fs.readdirSync(path.join(isolatedRoot,'zerotier44')),['disposable']);
  return result;
 }finally{
  for(const key of Object.keys(require.cache))if(key.startsWith(tree+path.sep))delete require.cache[key];
  fs.rmSync(dir,{recursive:true,force:true});
 }
}
module.exports=Object.freeze({assemble,isolated});
