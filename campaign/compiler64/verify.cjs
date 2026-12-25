'use strict';
const {createHash}=require('node:crypto');
const sha=text=>createHash('sha256').update(text).digest('hex');
function canonical(value){
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  if(value && typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
  return JSON.stringify(value);
}
function pin(pack){
  const {revision,...data}=pack;
  return sha(canonical(data));
}
// Data must remain inert before schema validation or canonicalization.
// This also covers build-time callers with in-memory objects rather than JSON.
function dataOnly(v){
  if(v===null||typeof v==='string'||typeof v==='boolean'||Number.isFinite(v))return;
  if(!v||typeof v!=='object'||(Array.isArray(v)?Object.getPrototypeOf(v)!==Array.prototype:
    ![null,Object.prototype].includes(Object.getPrototypeOf(v))))throw Error('Expected ordinary author data');
  for(const k of Reflect.ownKeys(v)){
    if(Array.isArray(v)&&k==='length')continue;
    const d=Object.getOwnPropertyDescriptor(v,k);
    if(typeof k!=='string'||!d.enumerable||!Object.hasOwn(d,'value')||
      ['__proto__','constructor','prototype'].includes(k))throw Error('Unsupported author field');
    dataOnly(d.value);
  }
}
function verify(pack){
  dataOnly(pack);
  require("./validate.cjs").validate(pack);
  if(pin(pack)!==pack.revision)throw Error('pack revision mismatch');
  return pack;
}
module.exports={sha,pin,verify};
