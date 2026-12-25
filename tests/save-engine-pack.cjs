'use strict';
// Compile a disposable pack of the shipping dimensions, entirely from
// padding and public synthetic keys. Change only the fixture's data pins.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const bundle=require('../campaign/offline/runtime/bundle.cjs');
const {identity,journalGeneration,base,worldKey,roomKey,chunkSize}=require('../campaign/offline/pack/format.cjs');
const {size,generation}=require('../campaign/offline/pack/read.cjs');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const rooms=Object.fromEntries(Array.from({length:65},(_,i)=>['lab'+i,sha(String(i))]));
const head=sha(JSON.stringify(rooms));
const keys=[...base,...Object.values(rooms).map(roomKey),worldKey],prefix=12424456;
const bytes=new Uint8Array(size).fill(32);
let offset=0;
const files=keys.map((key,i)=>{
 const end=i===69?size:Math.floor(prefix*(i+1)/69);
 bytes.set(Buffer.from(JSON.stringify(i===3?{head,rooms}:{i})),offset);
 bytes[end-1]=10;
 const row={key,offset,size:end-offset,sha256:sha(bytes.subarray(offset,end))};
 offset=end;
 return row;
});
const manifest={...identity,catalog:head,files,size,chunkSize,generation:sha(bytes)};
const old={...manifest,generation:sha(bytes.subarray(0,prefix)),size:prefix,files:files.slice(0,69)};
function fixture(prefixPin=old.generation,catalog=head){
 const graph=bundle.graph();
 for(const file of ['format','read']){
  const id='campaign/offline/pack/'+file+'.cjs',source=graph.sources.get(id);
  graph.sources.set(id,source.replace(generation,manifest.generation).replace(journalGeneration,prefixPin).replace(identity.catalog,catalog));
 }
 return new Function(bundle.assemble(graph)+';return HouseRuntime.pack')();
}
async function test(){
 const pack=fixture(),times={};
 for(const [name,method] of [['sync','open'],['nativeCold','openAsync'],['nativeWarm','openAsync']]){
  const t=performance.now(),read=await pack[method](bytes,manifest);
  times[name]=Math.round(performance.now()-t);
  for(const [i,key] of keys.entries())assert.deepEqual(read(key),i===3?{head,rooms}:{i});
 }
 const prior=await pack.openAsync(bytes.subarray(0,prefix),old,true);
 assert.equal(prior(worldKey),null);
 assert.deepEqual(prior(base[0]),{i:0});
 const pinned=structuredClone(manifest),inFlight=pack.openAsync(bytes,pinned);
 bytes[0]^=1;pinned.files[0].key='other';
 assert.deepEqual((await inFlight)(base[0]),{i:0});
 await assert.rejects(pack.openAsync(bytes,manifest));
 bytes[0]^=1;bytes[prefix]^=1;
 await assert.rejects(pack.openAsync(bytes,manifest));
 bytes[prefix]^=1;
 const wrong=structuredClone(manifest);
 wrong.files[5].sha256=sha('different');
 await assert.rejects(pack.openAsync(bytes,wrong));
 assert.throws(()=>pack.open(bytes,wrong));
 await assert.rejects(fixture(sha('bad prefix')).openAsync(bytes,manifest));
 const catalog=sha('bad catalog');
 await assert.rejects(fixture(old.generation,catalog).openAsync(bytes,{...manifest,catalog}));
 console.log(JSON.stringify({environment:'Node worker factories',size,prefix,files:keys.length,ms:times,rejected:6}));
}
test().catch(e=>{console.error(e);process.exitCode=1});
