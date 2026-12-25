'use strict';
// Data-only decoder. Ship this pin in the signed runtime, never accept a
// generation or reader decision from the data being installed.
const {journalGeneration,worldKey,identity,check,sha,base,chunkSize,roomKey}=require('./format.cjs');
const generation='0e76db15537d6b016ed69d1f6c62aa957782e179e62079287c4b3e09ce648cb3';
const size=14562916;
function exact(v,names){
 check(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k)));
}
function validate(m,prior=false){
 const total=prior?12424456:size;
 exact(m,[...Object.keys(identity),'generation','size','chunkSize','files']);
 for(const [k,v] of Object.entries(identity))check(m[k]===v);
 check(m.generation===(prior?journalGeneration:generation)&&m.size===total&&m.chunkSize===chunkSize&&Array.isArray(m.files)&&m.files.length===(prior?69:70));
 let offset=0;
 const seen=new Set();
 for(const [i,r] of m.files.entries()){
  exact(r,['key','offset','size','sha256']);
  check(typeof r.key==='string'&&(i<4?r.key===base[i]:i===69?r.key===worldKey&&offset===12424456:/^rooms\/[a-f0-9]{64}\.json$/.test(r.key)));
  check(!seen.has(r.key)&&r.offset===offset&&Number.isSafeInteger(r.size)&&r.size>1&&
   typeof r.sha256==='string'&&/^[a-f0-9]{64}$/.test(r.sha256));
  seen.add(r.key);offset+=r.size;
 }
 check(offset===total);
}
// The sync decoder and installed worker execute the same ordered checks.
// No reader escapes until all yielded digests have been compared.
function* verify(bytes,manifest,prior){
 validate(manifest,prior);
 check(bytes instanceof Uint8Array&&bytes.byteLength===manifest.size);
 const copy=Buffer.from(bytes);
 yield [copy,manifest.generation];
 yield [copy.subarray(0,12424456),journalGeneration];
 const ranges=new Map();
 for(const {key,offset,size,sha256} of manifest.files){
  const slice=copy.subarray(offset,offset+size);
  check(slice[size-1]===10&&slice.indexOf(10)===size-1);
  yield [slice,sha256];
  ranges.set(key,slice);
 }
 function read(key){
  if(prior&&key===worldKey)return null;
  check(ranges.has(key));
  return JSON.parse(ranges.get(key).toString('utf8'));
 }
 const index=read(base[3]);
 check(index.head===identity.catalog);
 yield [Buffer.from(JSON.stringify(index.rooms)),identity.catalog];
 const rooms=Object.values(index.rooms);
 check(rooms.length===65&&rooms.every((pin,i)=>manifest.files[i+4].key===roomKey(pin)));
 return read;
}
function open(bytes,manifest,prior=false){
 const checks=verify(bytes,manifest,prior);
 for(;;){
  const {done,value}=checks.next();
  if(done)return value;
  check(sha(value[0])===value[1]);
 }
}
async function openAsync(bytes,manifest,prior=false){
 // No caller-owned metadata survives the first await. The generator
 // takes the same defensive byte copy as open before yielding its first view.
 const checks=verify(bytes,structuredClone(manifest),prior);
 for(;;){
  const {done,value}=checks.next();
  if(done)return value;
  // Bound peak native scratch space to one view. No JS copy per file.
  const digest=await globalThis.crypto.subtle.digest('SHA-256',value[0]);
  check(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')===value[1]);
 }
}
module.exports={journalGeneration,open,openAsync,validate,size,generation};
