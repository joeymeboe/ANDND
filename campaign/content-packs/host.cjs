'use strict';
// An independent host-only scenario registry supplies permissions and geometry.
// No ordinary campaign, enrollment or executable content is loaded from a pack.
const path=require('node:path');
const {randomInt,createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {resolve}=require('./compat.cjs'),reader=require('./play.cjs'),R=require('./retention.cjs');
const journal=require('../session-journal40.cjs');
const token=(x,n=32)=>typeof x==='string'&&x.length===n&&/^[0-9a-f]+$/.test(x);
const record=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const check=ok=>{if(!ok)throw Error('Content play unavailable')};
const title=cls=>cls[0].toUpperCase()+cls.slice(1);

function open(directory,{desk,config,draw=sides=>randomInt(1,sides+1)}){
 let db,closed=false;
 
 
 return Object.freeze({handle(peer,q){
   return {state:'unavailable'};
 },close(){closed=true;db?.close()}});
}
module.exports={open};
