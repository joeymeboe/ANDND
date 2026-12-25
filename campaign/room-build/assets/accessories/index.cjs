'use strict';
// Opt-in. Base callers continue to receive their frozen catalog and manifest.
const base=require('../library/index.cjs');
const {fromModels}=require('../catalog/index.cjs');
const {hash,lock,token}=require('../catalog/compile.cjs');
const {withDetail}=require('../models/finish.cjs');
const {build}=require('../models/index.cjs');
const {check}=require('../conversions/mesh.cjs');
function reject(code){
  throw Object.assign(new RangeError('Starter library '+code),{name:'ModelLibraryError',code});
}
function extend(){
  const original=require('../compact/index.cjs').open();
  const previous=['storage','adornments','furniture','scenery'].flatMap(k=>
    require('../extension/'+k+'.cjs').collection().map(m=>withDetail({...m,source:{type:'original',design:k+'-1'}})));
  const extra=require('./pieces.cjs').collection().map(withDetail);
  const api=fromModels([...build(),...previous,...require('../additions/pieces.cjs').collection().map(withDetail),
    ...require('../compact/pieces.cjs').collection().map(withDetail),...extra]);
  for(const m of original.catalog.models)check(api.get(m.id).revision===m.revision,'Original model changed');
  const manifest=base.manifest(api.catalog);
  function resolve(request) {
    if(!request||!token(request.kind))reject('bad-request');
    const {ids}=request;
    if(ids!==undefined&&(!Array.isArray(ids)||!ids.length||
      !Array.from(ids).every(token)||new Set(ids).size!==ids.length))reject('bad-selection');
    if(ids)for(const id of ids)api.get(id);
    const family=api.candidates(request);
    const options=ids?ids.map(id=>family.find(m=>m.id===id)):family;
    if(!options.length)reject('missing-role');
    if(options.includes(undefined))reject('incompatible-model');
    return Object.freeze(options);
  }
  function shopping(requests) {
    if(!Array.isArray(requests))reject('bad-request');
    return lock(Array.from(requests,r=>resolve(r).map(m=>m.id)));
  }
  const lib=Object.freeze({...api,manifest,resolve,shopping});
  const ids=extra.map(m=>m.id).sort();
  const pin=lock({version:1,base:original.catalog.revision,catalog:api.catalog.revision,
    library:manifest.revision,added:ids.map(id=>api.get(id))});
  return {lib,pin};
}
let current;
function open() {
  if(!current){
    const {lib,pin}=extend();
    check(hash(pin)===hash(require('./stock.json')),'Stale accessories pin');
    current=lib;
  }
  return current;
}
module.exports=Object.freeze({open,extend});

