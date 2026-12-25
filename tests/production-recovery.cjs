'use strict';
// Disposable synthetic plays. No writes outside the in-memory disk.
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V,disk,area}=require('./area-lib.cjs');
const kib=2**10;
async function main(){
 const d=disk(),v=V.open(d),neighbor=V.fresh(area),book=V.fresh(area);
 v.commit(V.add(v.data,neighbor));
 v.commit(V.add(v.data,book));
 const playId=book.play.play;
 let play=book.play;
 function step(action,id){
   const before=play;
   play=P.step(area,play,P.request(area,play,action,id));
   assert.equal(before.history.length,before.revision);
 }
 function save(){
   v.commit(V.update(v.data,{...book,play}));
   const restored=V.open(d);
   assert.deepEqual(restored.current.play,play);
   assert.deepEqual(restored.data.slots[0],neighbor);
   assert.equal(restored.bytes,v.bytes);
   return v.bytes;
 }
 step({verb:'consult',text:'What can I see?'},'public-action-1');
 for(let i=1;i<3000;i++)step({verb:'switch'});
 const old=save();
 assert(d.rows.filter(Boolean).every(s=>JSON.parse(s).version===1&&
   JSON.parse(s).payload.slots.every(b=>Array.isArray(b.play.history))));
 step({verb:'consult',text:'Can I climb?'});
 const compact=save();
 assert(compact<old);
 console.log('PASS 3,000 original receipts',old,'bytes. 3,001 compact receipts',compact,'bytes. Current and neighboring plays match exactly.');
 for(let i=play.revision;i<A.maxHistory-2;i++)step({verb:'switch'});
 step({verb:'consult',text:'I climb'});
 assert(play.pending);
 const bytes=save();
 const pass='isolated test backup',raw=await V.backup(v.current,pass);
 assert(raw.length<2*1024*kib&&!raw.includes('I climb')&&!raw.includes(playId)&&!raw.includes(neighbor.play.play));
 const archive=JSON.parse(raw);
 archive.data=(archive.data[0]==='A'?'B':'A')+archive.data.slice(1);
 await assert.rejects(V.restore(JSON.stringify(archive),pass,[area]));
 await assert.rejects(V.restore(raw,pass,[]),/Missing content/);
 await assert.rejects(V.restore(raw,pass+'z',[area]));
 const clock=Date.now;
 try{
   Date.now=()=>clock()+200*86400000;
   const restored=await V.restore(raw,pass,[area]);
   assert.deepEqual(restored,v.current);
   const fresh=disk(),clean=V.open(fresh);
   clean.commit(V.add(clean.data,restored));
   const command=P.request(area,play,{verb:'confirm'});
   assert.deepEqual(v.send(command),clean.send(command));
   assert.deepEqual(V.open(fresh).current,V.open(d).current);
   assert.equal(clean.current.play.revision,A.maxHistory);
   assert.equal(clean.current.play.pending,null);
   const prior=fresh.rows.slice();
   assert.throws(()=>clean.send(P.request(area,clean.current.play,{verb:'switch'})),/capacity/);
   assert.deepEqual(fresh.rows,prior);
   console.log('PASS',A.maxHistory-1,'story decisions',bytes,'vault bytes,',raw.length,'encrypted bytes. Wrong passphrase, changed ciphertext and missing revision rejected. Clean restore after simulated 200 days, final decision identical. Capacity refusal preserves both generations.');
 }finally{Date.now=clock}
 const future=disk();
 future.rows.splice(0,2,...d.rows);future.rows[0]=JSON.stringify({version:2,payload:{}});
 const original=future.rows.slice();
 assert.throws(()=>V.open(future),/newer/i);
 assert.deepEqual(future.rows,original);
 const tear=disk();
 tear.rows.splice(0,2,...d.rows);
 const newest=JSON.parse(d.rows[0]).generation>JSON.parse(d.rows[1]).generation?0:1;
 tear.rows[newest]=tear.rows[newest].slice(0,-30);
 const repaired=V.open(tear);
 assert(repaired.recovered);
 assert.deepEqual(repaired.current.play,play);
 assert.deepEqual(repaired.data.slots[0],neighbor);
 console.log('PASS future schema held intact, torn generation returned to previous pending choice without touching the other play.');
 const dense=V.fresh(area);
 for(let i=0;i<870;i++){
   const cmd=P.request(area,dense.play,{verb:'consult',text:'木'.repeat(300)});
   dense.play=P.step(area,dense.play,cmd);
 }
 const denseDisk=disk(),large=V.open(denseDisk);
 large.commit(V.add(large.data,dense));
 assert(large.bytes<2048*kib&&large.bytes>1536*kib);
 const packageData=await V.backup(large.current,pass);
 assert.equal(JSON.parse(packageData).backup,2);
 assert.deepEqual(await V.restore(packageData,pass,[area]),large.current);
 await assert.rejects(V.restore(packageData,pass+'x',[area]));
 console.log('PASS',large.bytes,'byte UTF-8 play,',packageData.length,'encrypted file bytes. Compression fallback passed full replay and rejected wrong passphrase.');
}
main().catch(e=>{console.error(e.stack);process.exitCode=1});
