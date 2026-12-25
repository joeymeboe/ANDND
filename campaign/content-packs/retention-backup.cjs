// Offline host companion to a verified journal copy. The caller supplies
// a cold, isolated journal (or holds its writer lock), complete references
// and the *current* host policy, never authority from the archive itself.
'use strict';
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {select}=require('./retention.cjs');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const check=x=>{if(!x)throw Error('Campaign recovery unavailable.')};

// Never evict on a partial scan. A draft keeps its set and reader as an
// adjacent content pin. Supply backup pins from retained verified receipts.
function capture(store,{defaults,drafts,backups},options){
  check(Array.isArray(drafts)&&Array.isArray(backups));
  const bundles=new Map(),pins=new Map(),objects=new Set(),manifests=new Set();
  const source={...options,load:set=>{
    if(!bundles.has(set))bundles.set(set,structuredClone(options.load(set)));
    return bundles.get(set);
  }};
  function keep(pin){
    const key=hash(pin);
    if(pins.has(key))return;
    const result=select({content:pin},source);
    check(result.ok);
    pins.set(key,result.binding);
  }
  const journal=store.bookmarks().map(({id,revision})=>{
    const row=store.read(id);
    check(row.revision===revision);
    if(Object.hasOwn(row.snapshot,'content'))keep(row.snapshot.content);
    return [id,revision,hash(row.snapshot)];
  });
  if(defaults!==null){
    keep(defaults.active);
    if(defaults.previous!==null)keep(defaults.previous);
  }
  for(const pin of [...drafts,...backups])keep(pin);
  for(const bundle of bundles.values()){
    for(const id of Object.keys(bundle.objects))objects.add(id);
    for(const id of Object.keys(bundle.manifests))manifests.add(id);
  }
  const archive={v:1,journal:hash(journal),bundles:Object.fromEntries(bundles)};
  const receipt={digest:hash(archive),pins:[...pins.values()],sets:[...bundles.keys()].sort(),
    objects:[...objects].sort(),manifests:[...manifests].sort()};
  return {archive,receipt};
}
// Compare against the independently retained receipt and the copied
// journal, not a checksum extracted from the untrusted archive. Re-run the
// dependency resolver before returning *any* bytes for isolated staging.
function recover(store,refs,options,archive,receipt){
  try{
    check(archive.v===1&&hash(archive)===receipt.digest);
    const rebuilt=capture(store,refs,{...options,load:id=>archive.bundles[id]});
    check(equal(rebuilt.receipt,receipt));
    return {ok:true,bundles:new Map(Object.entries(rebuilt.archive.bundles))};
  }catch{return {ok:false,hold:'recovery-unavailable'}}
}
module.exports={capture,recover};
