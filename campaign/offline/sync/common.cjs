'use strict';
const crypto=require('node:crypto');
function check(ok){if(!ok)throw Error('Offline record unavailable.')}
const token=(x,n=32)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const sha=x=>token(x,64);
const hash=text=>crypto.createHash('sha256').update(text).digest('hex');
const digest=x=>hash(JSON.stringify(x));
const integer=x=>Number.isSafeInteger(x)&&x>=0;
function keys(x,required,extra=[]){
 check(x&&typeof x==='object'&&!Array.isArray(x)&&required.every(k=>Object.hasOwn(x,k))&&
   Object.keys(x).every(k=>required.includes(k)||extra.includes(k)));
}
const chunk=40960,maxWire=64*1024*1024,batchLimit=16;
function encode(x){
 const text=Buffer.from(JSON.stringify(x),'utf8').toString('base64');
 check(text.length<=maxWire);return text;
}
function decode(text){
 check(typeof text==='string'&&text.length<=maxWire);
 const x=JSON.parse(Buffer.from(text,'base64').toString('utf8'));
 check(encode(x)===text);return x;
}
function packet(p,page=chunk){
 check(integer(p.offset)&&p.offset%page===0&&integer(p.total)&&p.total<=maxWire&&p.offset<p.total&&
   sha(p.transfer)&&sha(p.partHash)&&typeof p.data==='string'&&p.data.length===Math.min(page,p.total-p.offset)&&
   /^[A-Za-z0-9+/]+={0,2}$/.test(p.data)&&hash(p.data)===p.partHash);
}
function slice(text,offset,page=chunk){
 const data=text.slice(offset,offset+page);
 return {offset,total:text.length,transfer:hash(text),data,partHash:hash(data)};
}
function requestSize(q){
 const n=Buffer.byteLength(JSON.stringify({id:'0'.repeat(32),token:'0'.repeat(64),request:q})+'\n','utf8');
 check(n<=65536);return n;
}
module.exports={check,token,sha,hash,digest,integer,keys,chunk,maxWire,batchLimit,encode,decode,packet,slice,requestSize};
