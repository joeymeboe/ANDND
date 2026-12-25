'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
// Pin the reviewed XYZ float32 + RGBA8 stream, not its offset in the demo.
const approved='22b31f575ece29a6efa0942bc04e6426d71688c5f2a098db3e4307fda310cbbd';
function script(){
 const read=name=>fs.readFileSync(path.join(__dirname,name));
 const rows=JSON.parse(read('scene.json')).meshes.filter(m=>m.name==='hero');
 if(rows.length!==1)throw Error('Expected one hero');
 const {first,count,bounds}=rows[0],src=read('scene.bin');
 if(!Number.isSafeInteger(first)||first<0||count!==28896||(first+count)*16>src.length)
   throw Error('Invalid hero range');
 const bytes=src.subarray(first*16,(first+count)*16);
 if(createHash('sha256').update(bytes).digest('hex')!==approved)throw Error('Review changed hero mesh');
 const box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
 for(let i=0;i<bytes.length;i+=16)for(let k=0;k<3;k++){
   const x=bytes.readFloatLE(i+4*k);
   box[k]=Math.min(box[k],x);box[k+3]=Math.max(box[k+3],x);
 }
 if(!box.every((x,i)=>x===bounds[i]))throw Error('Invalid hero bounds');
 return 'const RoomHeroBytes="'+bytes.toString('base64')+'";\n';
}
module.exports={script};
