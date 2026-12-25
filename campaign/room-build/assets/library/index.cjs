'use strict';
// One desktop entry point for model shopping and verified catalog access.
// A result is a family of visual options, never a pose or reader grant.
const {open:catalog}=require('../catalog/index.cjs');
const {hash,lock,token}=require('../catalog/compile.cjs');
const {packs}=require('../sources/source-index.json');
function reject(code) {
  const err=new RangeError('Starter library '+code);
  err.name='ModelLibraryError';
  err.code=code;
  throw err;
}
function manifest(data) {
  const origins={};
  for(const m of data.models) {
    const ref=m.source;
    const source=ref.type==='original'?{type:ref.type,design:ref.design}:
      {type:ref.type,inputs:ref.sources.map(s=>({pack:s.pack,stem:s.stem,revision:s.revision,
        license:s.license,files:s.files.map(([name,sha256])=>{
          const pack=packs.find(p=>p.id===s.pack);
          const pin=pack?.files.find(f=>f.file===name&&f.sha256===sha256);
          if(!pin)reject('source-mismatch');
          return {name,sha256,url:pin.url};
        })}))};
    origins[m.id]={revision:m.revision,source};
  }
  const pin={version:1,catalog:data.revision,origins};
  return lock({...pin,revision:hash(pin)});
}
let cached;
function open() {
  if(cached)return cached;
  const api=catalog();
  const pin=manifest(api.catalog);
  if(hash(pin)!==hash(require('./manifest.json')))reject('stale-library');
  function resolve(request) {
    if(!request||!token(request.kind))reject('bad-request');
    const {kind,support,ids,maxSize,top,above,anchor}=request;
    if(ids!==undefined&&(!Array.isArray(ids)||!ids.length||
      !Array.from(ids).every(token)||new Set(ids).size!==ids.length))reject('bad-selection');
    if(ids)for(const id of ids)api.get(id);
    const family=api.candidates({kind,support,top,above,maxSize,anchor});
    const options=ids?ids.map(id=>family.find(m=>m.id===id)):family;
    if(!options.length)reject('missing-role');
    if(options.includes(undefined))reject('incompatible-model');
    return Object.freeze(options);
  }
  // Only local model IDs are returned. The caller keeps its own marker keys,
  // permissions and transformations. Do not use a model name to infer action.
  function shopping(requests) {
    if(!Array.isArray(requests))reject('bad-request');
    return lock(Array.from(requests,r=>resolve(r).map(m=>m.id)));
  }
  cached=Object.freeze({...api,manifest:pin,resolve,shopping});
  return cached;
}
module.exports=Object.freeze({open,manifest});

