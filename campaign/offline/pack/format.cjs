'use strict';
const {createHash}=require('node:crypto');
const identity=Object.freeze({schema:1,engine:'andnd.house.41',reader:41,
 revision:'51dbffbb30fd69714c15be9d881472f6c6f00a6fd1c5cddc2f2cee12f07ab971',
 rules:'84cd71659c8daaf74a8750153af1bc262b1dee4e35d3d8e1823351a756ba768a',
 catalog:'0e69008079a01e1714d6d96cf4e0d21f0675c0a993ef8d19f09c45ac9de15149'});
function check(ok){if(!ok)throw Error('Offline pack rejected')}
const sha=v=>createHash('sha256').update(v).digest('hex');
function roomKey(pin){check(/^[0-9a-f]{64}$/.test(pin));return 'rooms/'+pin+'.json'}
const base=['house/core.json','house/geometry.json','house/fittings.json','house/catalog.json'];
const worldKey='world/catalog-1.json';
const worldRevision='e2b30a3c680478ac1db73755b55ae46e1d2cbe1689b66e637b52f70c9a9728d7';
const journalGeneration='4d1b9e29482f5196abf0a90f22855d5c3872694cfe58d19f9fa596e08f6e7852';
const chunkSize=32768;
function dataOnly(value){
 if(typeof value==='number')check(Number.isFinite(value));
 else if(typeof value==='string')check(value.length<=512&&!/(?:<\s*script\b|javascript\s*:|https?:\/\/|\bprivate\/|\.\.\/|\.(?:pdf|md|cjs|html)\b|[\x00-\x08])/i.test(value));
 else if(value!==null&&typeof value!=='boolean'){
  check(value&&typeof value==='object');
  if(Array.isArray(value)){for(const v of value)dataOnly(v);return}
  check(Object.getPrototypeOf(value)===Object.prototype);
  for(const k of Object.keys(value)){
   check(!['__proto__','prototype','constructor','script','executable','password','apiKey','history','journal'].includes(k));
   dataOnly(k);dataOnly(value[k]);
  }
 }
}
// UTF-8 records in manifest order. A newline after each permits incremental
// decoding. Bind the authenticated manifest to these exact bytes on open.
function encode(files){
 check(files.length===70);
 const table=[],buffers=[],expected=base.concat(Object.values(files[3][1].rooms).map(roomKey),worldKey);
 check(new Set(expected).size===70);
 let offset=0;
 for(const [key,value] of files){
  check(expected[table.length]===key);
  dataOnly(value);
  const b=Buffer.from(JSON.stringify(value)+'\n');
  table.push({key,offset,size:b.length,sha256:sha(b)});buffers.push(b);offset+=b.length;
 }
 const bytes=Buffer.concat(buffers);
 check(table[69].offset===12424456&&sha(bytes.subarray(0,table[69].offset))===journalGeneration);
 check(files[69][1].revision===worldRevision);
 const manifest={...identity,generation:sha(bytes),size:offset,chunkSize,files:table};
 return {manifest,bytes};
}
module.exports={worldKey,worldRevision,journalGeneration,check,identity,roomKey,encode,sha,base,chunkSize};
