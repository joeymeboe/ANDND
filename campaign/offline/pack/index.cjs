'use strict';
const {compile:produce}=require('./compile.cjs');
const {check,sha,chunkSize}=require('./format.cjs');
const {open,validate,size,generation}=require('./read.cjs');
const sealed=new WeakMap();
function compile(options){
 const result=produce(options);
 validate(result.manifest);
 sealed.set(result,Buffer.from(result.bytes));
 return result;
}
function files(bytes,manifest){
 const read=open(bytes,manifest);
 return Object.fromEntries(manifest.files.map(({key})=>[key,JSON.stringify(read(key))]));
}
// Only the enrolled host calls this after checking the operation and peer.
// Offsets are byte counts, so an interrupted local write can resume anywhere.
function chunk(pack,pin,offset){
 const data=sealed.get(pack);
 check(data&&pin===generation&&Number.isSafeInteger(offset)&&offset>=0&&offset<size);
 const slice=data.subarray(offset,offset+chunkSize);
 return {generation,offset,total:size,data:slice.toString('base64'),sha256:sha(slice)};
}
function decode(row,offset){
 check(row&&Object.keys(row).length===5&&row.generation===generation&&row.total===size&&
  Number.isSafeInteger(offset)&&offset>=0&&offset<size&&row.offset===offset&&
  typeof row.data==='string'&&row.data.length===4*Math.ceil(Math.min(chunkSize,size-offset)/3));
 const b=Buffer.from(row.data,'base64');
 check(b.length===Math.min(chunkSize,size-offset)&&b.toString('base64')===row.data&&sha(b)===row.sha256);
 return b;
}
module.exports=Object.freeze({compile,files,chunk,decode,open,validate,generation,size,chunkSize});
