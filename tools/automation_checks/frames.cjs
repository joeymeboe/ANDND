'use strict';
// Rank already verified, witnessed scene samples for visual review. No engine
// or journey is opened here. A matching digest is never approval to ship.
const A=require('node:assert/strict'),{createHash}=require('node:crypto');
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

function sample({ordinal,width,combat,frame,chart,actions,actors,canLight=false,destinations}){
 A(Number.isSafeInteger(ordinal)&&ordinal>0&&Number.isSafeInteger(width)&&width>0&&frame);
 A(typeof combat==='boolean'&&Array.isArray(actions));
 let kind=combat?'combat':'walk';
 if(!combat&&(!frame.walk||!frame.floor)){
   // Caller already checked the reader's unlit flag AND a current matching offer.
   A.equal(canLight,true,'Missing verified light recovery');
   kind='recoverable-darkness';
 }else if(!combat){
   A(Number.isSafeInteger(destinations)&&destinations>=0,'Missing verified route count');
   if(!destinations)kind='no-destination';
 }else A(frame.orbit&&frame.floor&&actors,'Incomplete live fight');
 return {ordinal,width,combat,kind,digest:digest([frame,chart,actions,actors,destinations])};
}

function compare(previous,current){
 const read=report=>{
   A(report.schema===1&&Array.isArray(report.samples)&&report.samples.length,'Expected a frame index');
   const byKey=new Map();
   for(const row of report.samples){
     A(Number.isSafeInteger(row.ordinal)&&row.ordinal>0&&Number.isSafeInteger(row.width)&&row.width>0);
     A(typeof row.combat==='boolean'&&/^[0-9a-f]{64}$/.test(row.digest));
     A(row.combat?row.kind==='combat':['walk','recoverable-darkness','no-destination'].includes(row.kind));
     const key=[row.ordinal,row.combat?'combat':'room',row.width].join('/');
     A(!byKey.has(key),'Duplicate scene sample');
     byKey.set(key,row);
   }
   return byKey;
 };
 const left=read(previous),right=read(current);
 const added=[],changed=[],absent=[],dark=[],noRoute=[];
 for(const [key,row] of right){
   const before=left.get(key);
   if(!before)added.push(key);
   else if(before.digest!==row.digest||before.kind!==row.kind)changed.push(key);
   if(row.kind==='recoverable-darkness')dark.push(key);
   if(row.kind==='no-destination')noRoute.push(key);
 }
 for(const key of left.keys())if(!right.has(key))absent.push(key);
 return {added,changed,absent,dark,noRoute,scope:'Witnessed frames only. Inspect renderer changes separately.'};
}
if(require.main===module){
 const args=process.argv.slice(2);
 A.equal(args.length,2,'Provide two private scene-index JSON paths');
 console.log(JSON.stringify(compare(...args.map(p=>JSON.parse(require('node:fs').readFileSync(p)))),null,2));
}
module.exports={sample,compare};
