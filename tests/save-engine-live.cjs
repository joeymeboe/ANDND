'use strict';
// Exercise the actual worker runtime with the public lab and a deterministic
// roll. The string-only store and independent desktop views are the oracles.
const A=require('node:assert/strict'),vm=require('node:vm');
const {fixture,table,reference,generation,play}=require('./offline-runtime.cjs');
const {commands,views}=reference(true),files=JSON.stringify(table());
const script=fixture(),copy=x=>JSON.parse(JSON.stringify(x));
const flags={graphics:true,orbit:2,rolls:true};
function open(live,raw=null){
 const counts={reads:0,seals:0};
 const ctx=vm.createContext({TextEncoder,TextDecoder,atob,btoa,crypto,counts,files,generation});
 vm.runInContext(`
   const parse=JSON.parse,stringify=JSON.stringify;
   JSON.parse=(s,...args)=>{if(typeof s==='string'&&s.startsWith('{"data":')&&s.includes('"seal":'))counts.reads++;return parse(s,...args)};
   JSON.stringify=(v,...args)=>{if(v?.seen&&v.queue&&v.local)counts.seals++;return stringify(v,...args)};
   globalThis.structuredClone=x=>x===undefined?x:parse(stringify(x));
 `+script,ctx);
 const app=vm.runInContext('HouseRuntime.open({read:k=>JSON.parse(files)[k],generation})',ctx);
 const phone=app.sync({generation,store:{live,read:()=>raw,write(k,b,v){A.equal(k,play);A.equal(raw,b);raw=v}}});
 function send(q,options=flags){
   const cmd=vm.runInContext('JSON.parse('+JSON.stringify(JSON.stringify(q))+')',ctx);
   if(q.op==='new')return copy(app.resume(phone.commit({...cmd,seed:11,operation:'a'.repeat(32)}),320,flags));
   return copy(phone.play(cmd,options));
 }
 return {app,phone,counts,send,get value(){return raw}};
}
async function main(){
 const old=open(false),live=open(true),{app,phone,send,counts}=live;
 const bytes=[],tokens=[];
 for(let i=0;i<=3;i++){
   const q=commands[i];
   A.deepEqual(old.send(q),views[i]);
   A.deepEqual(send(q),views[i]);
   bytes.push(old.value);tokens.push(live.value);
   A.ok(Object.isFrozen(live.value));
   A.throws(()=>structuredClone(live.value));
   A.equal(app.capture(play,live.value).state.play.revision,i);
 }
 A.deepEqual(send(commands[4],{...flags,recover:commands[3].operation}),views[4]);
 A.ok(!send(commands[3]).rollResult);
 A.equal(live.value,tokens[3]);
 A.throws(()=>send({...commands[3],operation:'b'.repeat(32)}));
 const rules={op:'rules',revision:0,values:{fastRun:true},play,width:320,operation:'c'.repeat(32),stamp:views[3].stamp};
 A.deepEqual(send(rules),old.send(rules));
 A.equal(phone.checkpoint(play).prefs.revision,1);
 A.deepEqual(counts,{reads:0,seals:0});
 A.equal(await phone.encodeLocal(play,live.value),old.value);
 A.equal(await phone.encodeLocal(play,old.value),old.value);
 await A.rejects(phone.encodeLocal('b'.repeat(32),live.value));
 for(const i of [3,1,2,0])A.equal(await phone.encodeLocal(play,tokens[i]),bytes[i]);
 const route=open(true,bytes[0]);
 route.phone.status(play);
 const batch=route.phone.begin(play);
 route.send(commands[1]);route.send(commands[2]);
 batch.publish(1);const first=route.value;
 A.equal(route.phone.status(play).pending,2);
 batch.publish(1);const second=route.value;
 route.send(commands[3]);batch.trim(0);batch.close();
 A.equal(second,route.value);
 A.deepEqual(route.counts,{reads:1,seals:1});
 A.equal(await route.phone.encodeLocal(play,second),bytes[2]);
 A.equal(await route.phone.encodeLocal(play,first),bytes[1]);
 A.deepEqual(open(true,bytes[2]).send(commands[3]),views[3]);
 A.deepEqual(route.send(commands[3]),views[3]);
 const data=JSON.parse(bytes[1]).data;
 data.base=data.local;data.queue=[];data.synced=true;data.incompatible=false;data.lastBackup=data.local.digest;
 const receipt=JSON.stringify({data,seal:require('../campaign/offline/sync/common.cjs').digest(data)});
 const merge=phone.prepareReceipt(play,bytes[1],receipt);
 const priorCounts={...counts};
 const mergedFirst=merge(tokens[2]),rebased=merge(live.value);
 A.deepEqual(counts,priorCounts);
 A.equal(JSON.parse(await phone.encodeLocal(play,mergedFirst)).data.queue.length,1);
 const result=JSON.parse(await phone.encodeLocal(play,rebased)).data;
 const expected=JSON.parse(old.value).data;
 A.deepEqual(result.queue,expected.queue.slice(2));A.deepEqual(result.local,expected.local);
 A.deepEqual(result.seen,expected.seen);
 A.throws(()=>phone.rebaseLocal(play,tokens[0],bytes[1],receipt));
 A.equal(await phone.encodeLocal(play,live.value),old.value);
 console.log('PASS live new, walk, pending and confirmed roll, duplicate, stale, rules, V2 bytes, reverse encode, reached only, rebase. Hot envelope parses/seals 0/0, seeded route 1/1.');
}
main().catch(e=>{console.error(e.stack?.slice(0,1100));process.exitCode=1});
