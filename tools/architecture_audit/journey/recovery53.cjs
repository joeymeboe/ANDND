'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const mod=name=>require(path.resolve(__dirname,'../../..',name)),api=mod('campaign/offline/pack/index.cjs');
const dir=path.resolve(__dirname,'../../../private/architecture-audit/5.3/inventory');
async function main(){
 const kit=await require('./fixture53.cjs').prepare(),raw=kit.prior(),prior=JSON.parse(raw).data;
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME,args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const directory=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'andnd-synthetic-'));
 const transport=mod('campaign/offline/transport.cjs').open({directory});
 try{
  const {context,page,play}=await kit.install(browser,{baseOnly:true,width:320});
  const read=()=>page.evaluate(id=>new Promise((resolve,reject)=>{
   const req=indexedDB.open('andnd.house.saves.2',1);
   req.onsuccess=()=>{
    const db=req.result,tx=db.transaction('plays'),s=tx.objectStore('plays');
    const reads=[id,[id,1],[id,2],[id,'before-144'],[id,'before-shared-world-1']].map(k=>s.get(k));
    tx.oncomplete=()=>{db.close();resolve(reads.map(r=>r.result))};tx.onabort=()=>reject(Error('read failed'));
   };
  }),play);
  const resume=()=>page.evaluate(async play=>{
   const v=await DMConnect.local.route({op:'resume',play,width:320});
   return {revision:v.revision,stamp:v.stamp,verbs:v.actions.map(a=>a.verb)};
  },play);
  const first=await resume();
  assert.equal(first.revision,prior.local.revision);assert.deepEqual((await read()).slice(0,2),[raw,raw]);
  console.log('Prior resumed',first.revision,first.verbs.slice(0,10));
  await page.evaluate(async play=>{
   const v=await DMConnect.local.route({op:'resume',play,width:320});
   const choice=v.actions.find(a=>a.verb==='follow');
   if(!choice)throw Error('No grouping command');
   await DMConnect.local.route({op:'choose',play,width:320,stamp:v.stamp,choice:choice.id,operation:'2'.repeat(32)});
  },play);
  const saved=await read(),updated=JSON.parse(saved[0]).data;
  assert.deepEqual(saved,[saved[0],saved[0],raw,raw,raw]);
  assert.deepEqual(updated.queue.slice(0,-1),prior.queue);
  assert.equal(updated.local.revision,first.revision+1);
  const old=await resume();
  console.log('Prior committed',updated.queue.length);
  let chunks=0,interrupted=false,resumed=false;
  const manifest=await transport.hello()||await transport.hello()||await transport.hello();
  assert.deepEqual(manifest,kit.pack.manifest);
  await page.exposeFunction('content53',async q=>{
   assert.equal(q.op,'house-read');
   if(chunks===16&&!interrupted){interrupted=true;return {status:'interrupted'}}
   if(chunks===16){assert.equal(q.offset,16*api.chunkSize);resumed=true}
   const reply=await transport.handle(q);
   chunks+=reply.chunks.length;
   return reply;
  });
  const provision=()=>page.evaluate(async manifest=>{
   const local=window.testLocal=HouseOffline({online:()=>!window.interrupted,exchange:async q=>{const r=await content53(q);if(r.status==='interrupted')window.interrupted=true;return r},notify(){}});
   await local.loaded();local.refresh(manifest);
  },kit.pack.manifest);
  await provision();
  await page.waitForFunction(()=>window.interrupted);
  await page.reload();await page.waitForFunction(()=>typeof DMConnect!=='undefined'&&DMConnect.local?.ready);
  assert.deepEqual(await resume(),old);assert.deepEqual(await read(),saved);
  await provision();
  await page.evaluate(gen=>new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error("No provision")),45000);
   function probe(){
   const req=indexedDB.open('andnd.house.packs.2',1);
   req.onsuccess=()=>{
    const db=req.result,r=db.transaction('packs').objectStore('packs').getKey([gen,'verified']);
    r.onsuccess=()=>{db.close();if(r.result){clearTimeout(timer);resolve(true)}else setTimeout(probe,250)};
   };
  }probe();
  }),api.generation);
  assert(interrupted&&resumed);assert.equal(chunks,Math.ceil(api.size/api.chunkSize));
  await page.reload();await page.waitForFunction(()=>typeof DMConnect!=='undefined'&&DMConnect.local?.ready);
  const full=await resume();assert.equal(full.revision,old.revision);assert.equal(full.stamp,old.stamp);assert.deepEqual(await read(),saved);
  await page.evaluate(()=>{
   const w=new Worker('/house-worker.js');let id=0;
   window.send53=m=>new Promise((resolve,reject)=>{
    w.onmessage=({data})=>data.ok?resolve(data.value):reject(Error(data.reason||'failed'));
    w.postMessage({...m,id:++id});
   });
  });
  const send=m=>page.evaluate(m=>send53(m),{play,snapshot:true,acquiring:true,...m});
  const receipts=[];
  let latest=saved,headData=updated,raced=false;
  const move=async step=>page.evaluate(async ({play,step})=>{
    const local=DMConnect.local,width=320;
    let v=await local.route({op:'resume',play,width});
    const id=()=>crypto.randomUUID().replaceAll('-','');
    async function choose(verb){
      const a=v.actions.find(a=>a.verb===verb&&(verb!=='go'||a.exterior));
      if(!a)throw Error('Missing '+verb+' at '+v.revision+' '+v.actions.filter(a=>a.verb==='go').length);
      v=await local.route({op:'choose',play,width,stamp:v.stamp,choice:a.id,operation:id()});
    }
    if(!step){
     for(let n=0;n<2;n++){
      await choose('go');if(v.pending)await choose('confirm');
     }
    }else{
     const path=v.frame.walk.routes.find(r=>r.path.length===1);
     if(!path)throw Error('No E7 stride');
     const trip=local.travel({op:'walk',play,width,choice:path.choice,target:path.path[0],operation:id(),stamp:v.stamp},()=>{});
     trip.reach(1,true);v=await trip.reply;
    }
    return v.revision;
  },{play,step});
  for(let i=0;i<40;i++){
   const request=await send({op:'request'});
   if(!request)break;
   const {sync:reply}=await transport.handle(request);
   receipts.push(reply.state);
   if(request.kind==='get'){assert.equal(reply.state,'current');assert.equal(reply.digest,headData.local.digest);break}
   if(reply.state==='checking')continue;
   assert(['more','rescued','backed'].includes(reply.state),reply.reason||reply.state);
   if(reply.state==='backed'&&!raced){
    assert.deepEqual(await read(),latest);
    const replay=await send({op:'request'});
    assert.deepEqual(replay,request);
    assert.deepEqual((await transport.handle(replay)).sync,reply);
    await assert.rejects(send({op:'receive',request,reply:{...reply,after:'0'.repeat(64)}}));
    assert.deepEqual(await read(),latest);
    const cross=await move(false);assert.equal(cross,5);
    assert.equal(await move(true),cross+1);
    latest=await read();headData=JSON.parse(latest[0]).data;
    assert(headData.local.snapshot.state.play.journey);
    assert.deepEqual(headData.queue.slice(0,2),updated.queue);
    raced=true;
   }
   await send({op:'receive',request,reply});
   if(reply.state==='backed'){
    const rows=await read();
    assert.equal(rows[0],rows[1]);assert.equal(rows[2],latest[0]);assert.equal(rows[3],raw);assert.equal(rows[4],raw);
    const after=JSON.parse(rows[0]).data;
    assert.deepEqual(after.local,headData.local);
    assert.deepEqual(after.queue,headData.queue.slice(reply.count));
    latest=rows;headData=after;
   }
  }
  assert(raced&&receipts.includes('rescued')&&receipts.filter(r=>r==='backed').length===2);
  assert.equal(headData.queue.length,0);assert(headData.synced);
  await page.reload();await page.waitForFunction(()=>typeof DMConnect!=='undefined'&&DMConnect.local?.ready);
  assert.equal((await resume()).revision,headData.local.revision);
  const journal=mod('campaign/session-journal40.cjs').open(directory);
  try{
   const head=journal.read(play);
   assert.equal(head.revision,headData.local.revision);assert.deepEqual(head.snapshot,headData.local.snapshot);
   assert(journal.hasReceipt(play,1,'2'.repeat(32)));
  }finally{journal.close()}
  // Another cold start with only the intact signed base. A post-crossing
  // save needs the versioned addition. It must not silently roll back.
  await page.evaluate(gen=>new Promise((resolve,reject)=>{
   const r=indexedDB.open('andnd.house.packs.2',1);
   r.onsuccess=()=>{
    const db=r.result,tx=db.transaction('packs','readwrite');
    tx.objectStore('packs').delete([gen,'verified']);
    tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>reject(Error('Synthetic content interruption'));
   };
  }),api.generation);
  await page.reload();
  await page.waitForFunction(()=>typeof DMConnect!=='undefined'&&DMConnect.local?.ready&&!DMConnect.local.loading);
  assert(await page.evaluate(id=>!DMConnect.local.local(id)&&DMConnect.local.label(id).includes('World data needed'),play));
  await assert.rejects(resume());assert.deepEqual(await read(),latest);
  await context.close();
  const result={generation:api.generation,size:api.size,chunks,interrupted,resumed,raced,missingHeld:true,receipts,duplicate:true,badAckRefused:true,origin:prior.local.digest,revision:headData.local.revision,queueAtUpgrade:updated.queue.length,queueAtEnd:headData.queue.length,unchanged:true,offlineRecovery:true};
  fs.writeFileSync(path.join(dir,'recovery.json'),JSON.stringify(result,null,2)+'\n');
  console.log('Verified',chunks,result.revision,result.queueAtEnd);
 }finally{await browser.close();await transport.close();fs.rmSync(directory,{recursive:true})}
}
main().catch(e=>{console.error(String(e.stack).split('\n').slice(0,4).join('\n').slice(0,480));process.exitCode=1});
