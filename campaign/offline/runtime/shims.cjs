'use strict';
// Inlined inside the worker. The reader is synchronous, including drawing.
// Only the listed methods belong to this compatibility layer.
function shims(hash,seed){
 function check(ok){if(!ok)throw Error('Unsupported offline primitive')}
 const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{ignoreBOM:true});
 class Buffer extends Uint8Array{
  static alloc(n){return new Buffer(n)}
  static isBuffer(b){return b instanceof Buffer}
  static byteLength(x){return typeof x==='string'?enc.encode(x).length:x.byteLength}
  static from(x,format='utf8'){
   if(typeof x!=='string')return new Buffer(x);
   if(format==='base64'){
    const text=atob(x),out=new Buffer(text.length);
    for(let i=0;i<out.length;i++)out[i]=text.charCodeAt(i);
    return out;
   }
   if(format==='hex'){
    check(/^(?:[a-f\d]{2})*$/i.test(x));
    return new Buffer((x.match(/../g)||[]).map(v=>parseInt(v,16)));
   }
   check(format==='utf8'||format==='ascii');return new Buffer(enc.encode(x));
  }
  static concat(parts){
   const out=new Buffer(parts.reduce((n,p)=>n+p.length,0));
   let i=0;for(const p of parts){out.set(p,i);i+=p.length}return out;
  }
  toString(format='utf8',start=0,end=this.length){
   const x=this.subarray(start,end);
   if(format==='base64'||format==='ascii'){
    let result='';for(let i=0;i<x.length;i+=16384)result+=String.fromCharCode(...x.subarray(i,i+16384));
    return format==='ascii'?result:btoa(result);
   }
   check(format==='utf8');return dec.decode(x);
  }
  copy(target,i=0,from=0,to=this.length){const part=this.subarray(from,to);target.set(part,i);return part.length}
  write(x,i,n,format){return Buffer.from(x,format).copy(this,i,0,n)}
  view(){return new DataView(this.buffer,this.byteOffset,this.byteLength)}
  readUInt32BE(i=0){return this.view().getUint32(i)}
  readUInt32LE(i=0){return this.view().getUint32(i,true)}
  readUInt16LE(i=0){return this.view().getUint16(i,true)}
  writeUIntBE(n,i,size){
   check(Number.isInteger(i)&&i>=0&&Number.isInteger(size)&&size>=1&&size<=6&&i+size<=this.length&&
    Number.isSafeInteger(n)&&n>=0&&n<256**size);
   for(let j=i+size-1;j>=i;j--){this[j]=n&255;n=Math.floor(n/256)}
   return i+size;
  }
  writeUInt32BE(n,i=0){this.view().setUint32(i,n);return i+4}
 }
 function equal(a,b){
  if(Object.is(a,b))return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Object.getPrototypeOf(a)!==Object.getPrototypeOf(b))return false;
  if(Array.isArray(a)){if(a.length!==b.length)return false}
  else if(Object.getPrototypeOf(a)!==Object.prototype&&Object.getPrototypeOf(a)!==null&&!ArrayBuffer.isView(a))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
 }
 // Worker inputs cross a structured-clone or JSON boundary. Structured
 // cloning also rejects any proxies in internally composed data. Refuse
 // accessor descriptors before reading a potentially computed property.
 function isProxy(x){
  if(!x||typeof x!=='object')return typeof x==='function';
  try{
   if(Reflect.ownKeys(x).some(k=>!Object.hasOwn(Object.getOwnPropertyDescriptor(x,k),'value')))return true;
   structuredClone(x);return false;
  }catch{return true}
 }
 const assert=Object.assign(v=>check(v),{equal:(a,b)=>check(Object.is(a,b)),deepEqual:(a,b)=>check(equal(a,b))});
 class Local{
  getStore(){return this.value}
  run(value,fn,...args){const old=this.value;try{this.value=value;return fn(...args)}finally{this.value=old}}
 }
 const table=Uint32Array.from({length:256},(_,n)=>{
  for(let k=0;k<8;k++)n=(n>>>1)^((n&1)?0xedb88320:0);return n;
 });
 function crc32(input){
  let n=-1;for(const b of input)n=table[(n^b)&255]^(n>>>8);return (~n)>>>0;
 }
 // RFC 1950 with stored DEFLATE blocks. The 8 MiB local reply budget
 // accommodates the 320/390px frame without a native compression library.
 function deflateSync(input){
  const n=input.length,blocks=Math.max(1,Math.ceil(n/65535)),out=Buffer.alloc(n+blocks*5+6);
  out.set([120,1]);let p=2,a=1,b=0;
  for(let i=0;i<blocks;i++){
   const start=i*65535,len=Math.min(n-start,65535);
   out.set([+(i===blocks-1),len,len>>>8,~len,(~len)>>>8],p);
   out.set(input.subarray(start,start+len),p+5);p+=5+len;
  }
  for(const x of input){a=(a+x)%65521;b=(b+a)%65521}
  out.writeUInt32BE(b*65536+a,p);return out;
 }
 function createHash(name){
  check(name==='sha256');const chunks=[];
  return {update(data){chunks.push(data instanceof Uint8Array?data:Buffer.from(data));return this},
   digest(format){check(format==='hex');return hash(chunks.length===1?chunks[0]:Buffer.concat(chunks))}};
 }
 function randomBytes(n){
  const out=Buffer.alloc(n);
  if(seed!==undefined&&n===4){check(seed===(seed>>>0));out.writeUInt32BE(seed);seed=undefined}
  else globalThis.crypto.getRandomValues(out);
  return out;
 }
 return {Buffer,modules:{'node:crypto':{createHash,randomBytes},'node:util':{isDeepStrictEqual:equal,types:{isProxy}},
  'node:async_hooks':{AsyncLocalStorage:Local},'node:assert/strict':assert,'node:zlib':{crc32,deflateSync}}};
}
module.exports=shims;
