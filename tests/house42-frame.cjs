// Compare decompressed pixels and the complete presentation, across encoders.
'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{inflateSync,crc32}=require('node:zlib');
function png(src){
 const b=Buffer.from(src.split(',')[1],'base64'),parts=[],data=[];
 for(let i=8;i<b.length;){
  const n=b.readUInt32BE(i),tag=b.toString('ascii',i+4,i+8),body=b.subarray(i+8,i+8+n);
  assert.equal(crc32(b.subarray(i+4,i+8+n)),b.readUInt32BE(i+8+n),'PNG checksum');
  (tag==='IDAT'?data:parts).push(body);i+=12+n;
 }
 return createHash('sha256').update(Buffer.concat([...parts,inflateSync(Buffer.concat(data))])).digest('hex');
}
const decoded=f=>f&&{...f,views:f.views.map(({image,...v})=>({...v,png:png(image)}))};
module.exports={decoded};
