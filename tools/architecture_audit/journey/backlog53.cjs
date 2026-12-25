'use strict';
// One generated legal trajectory only. No general-purpose save importer.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../..'),base=path.join(root,'private/architecture-audit/5.3');
const sha=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
const input=path.join(base,'code/pair-return.json');
const {prepare}=require('./fixture53.cjs');
let stage='init';
async function main(){
 assert.equal(fs.realpathSync(input),input);
 const raw=fs.readFileSync(input,'utf8'),{data}=JSON.parse(raw),cp=data.local;
 assert.equal(cp.play,'b'.repeat(32));assert.equal(cp.snapshot.state.play.seed,7);
 assert(cp.snapshot.state.play.journey&&cp.snapshot.state.play.cleared['enc-insult']);
 assert(data.queue.length===cp.revision+1);
 const kit=await prepare();
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME,args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const directory=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'andnd-queue53-'));
 const transport=require('../../../campaign/offline/transport.cjs').open({directory});
 try{
  stage='worker';
  const starting=transport.hello();
  const {context,page,play}=await kit.install(browser,{width:390,raw});
  const manifest=await starting||await transport.hello()||await transport.hello();
  assert.deepEqual(manifest,kit.pack.manifest);
  async function resume(){
   return page.evaluate(async play=>{
    const v=await DMConnect.local.route({op:'resume',play,width:390});
    return {revision:v.revision,stamp:v.stamp,actors:v.frame?.actors?.length,dark:!!v.dark};
   },play);
  }
  stage='cold';
  const before=await resume();assert.equal(before.revision,cp.revision);assert.equal(before.actors,2);
  stage='return';
  const dm=require('../../../campaign/dm-house43.cjs').open();
  const action=dm.scene(dm.restore(cp.snapshot.state,cp.snapshot.head)).actions.find(a=>a.op==='go'&&dm.linkAnchor(a.target)==='e7');
  assert(action);
  const stats=await page.evaluate(async ({play,choice})=>{
   const local=DMConnect.local,width=390,op=()=>crypto.randomUUID().replaceAll('-','');
   let v=await local.route({op:'resume',play,width});
   const bytes=()=>new TextEncoder().encode(JSON.stringify(v)).length;
   let peak=bytes();
   const key=v.actions.find(r=>r.id===choice)?.passageKey;
   if(!key)throw Error('E7');
   for(let i=0;i<8;i++){
    const a=v.actions.find(r=>r.passageKey===key);
    if(!a)throw Error('MissingApproach');
    if(a.atSite){
     v=await local.route({op:'choose',play,width,stamp:v.stamp,operation:op(),choice:a.id});
     peak=Math.max(peak,bytes());
     if(v.pending)v=await local.route({op:'choose',play,width,stamp:v.stamp,operation:op(),choice:v.actions.find(a=>a.verb==='confirm').id});
     return {revision:v.revision,actors:v.frame?.actors?.length,peak:Math.max(peak,bytes())};
    }
    const route=v.frame.approaches.find(x=>x.choice===a.id);
    if(!route)throw Error('NoRoute');
    const trip=local.travel({op:'walk',play,width,stamp:v.stamp,operation:op(),choice:route.via,target:route.path.at(-1)},()=>{});
    trip.reach(route.path.length,true);v=await trip.reply;peak=Math.max(peak,bytes());
   }
   throw Error('Unreachable');
  },{play,choice:action.id});
  const initial=await resume();
  console.log('Return',stats,initial.revision,initial.actors,initial.dark);
  assert.equal(initial.revision,stats.revision);
  const saved=await page.evaluate(id=>new Promise(resolve=>{
    const r=indexedDB.open('andnd.house.saves.2',1);
    r.onsuccess=()=>{const db=r.result,x=db.transaction('plays').objectStore('plays').get(id);x.onsuccess=()=>{db.close();resolve(x.result)}};
  }),play);
  const final=JSON.parse(saved).data;
  assert.deepEqual(final.queue.slice(0,data.queue.length),data.queue);
  const restored=dm.restore(final.local.snapshot.state,final.local.snapshot.head);
  assert.equal(dm.scene(restored).place,'porch');
  const members=Object.values(restored.play.members);
  assert.equal(members.length,2);
  assert(members.every(m=>m.place==='porch'&&m.status==='alive'));
  const visible=initial.actors===2||initial.dark&&dm.unlit(restored);
  assert(visible,'Participant visibility must match the session reader');
  assert(stats.peak<require('../../../campaign/reply-limits.cjs').zeroTier.session);
  let maxRequest=0,maxReply=0;
  async function attach(){
   await page.evaluate(()=>{
    const w=new Worker('/house-worker.js');let id=0;
    window.sync53=m=>new Promise((resolve,reject)=>{
     w.onmessage=({data})=>data.ok?resolve(data.value):reject(Error(data.reason||'worker retry'));
     w.postMessage({...m,id:++id});
    });
   });
  }
  await attach();
  const send=m=>page.evaluate(m=>sync53(m),{play,snapshot:true,acquiring:true,...m});
  let restart=false,rescued=false,backed=false,current=false,packets=0,checks=0;
  for(let i=0;i<200&&!current;i++){
   stage='request';
   const request=await send({op:'request'});
   assert(request);
   stage='transport';
   maxRequest=Math.max(maxRequest,Buffer.byteLength(JSON.stringify(request)));
   const {sync:r}=await transport.handle(request);
   maxReply=Math.max(maxReply,Buffer.byteLength(JSON.stringify(r)));
   assert(maxRequest<65536-256&&maxReply<8*1024*1024-256);
   if(r.state==='checking'){
    checks++;await new Promise(resolve=>setTimeout(resolve,500));continue;
   }
   packets++;
   stage='response '+r.state+' '+(r.reason||'');
   if(request.kind==='get'){assert.equal(r.state,'current');assert.equal(r.digest,final.local.digest);current=true;break}
   if(r.state==='rescued')rescued=true;
   else if(r.state==='backed'){assert.equal(r.count,final.queue.length);assert.equal(r.after,final.local.digest);backed=true}
   else assert.equal(r.state,'more');
   await send({op:'receive',request,reply:r});
   if(!restart&&request.kind==='snapshot'&&r.state==='more'){
    stage='partial restart';
    await page.reload();await page.waitForFunction(()=>typeof DMConnect!=='undefined'&&DMConnect.local?.ready);
    await attach();
    const retry=await send({op:'request'});
    assert.equal(retry.transfer,request.transfer);assert.equal(retry.offset,r.offset);restart=true;
   }
  }
  assert(restart&&rescued&&backed&&current);
  stage='compare';
  await page.reload();await page.waitForFunction(()=>typeof DMConnect!=='undefined'&&DMConnect.local?.ready);
  assert.deepEqual(await resume(),initial);
  const journal=require('../../../campaign/session-journal40.cjs').open(directory);
  try{
   const record=journal.read(play);
   assert.equal(record.revision,final.local.revision);
   assert.deepEqual(record.snapshot,final.local.snapshot);
  }finally{journal.close()}
  await context.close();
  const result={input:sha(raw),client:sha(kit.html),worker:sha(kit.worker),generation:manifest.generation,revision:final.local.revision,queued:final.queue.length,stats,maxRequest,maxReply,bytes:Buffer.byteLength(saved),packets,checks,restart,rescued,backed,current,actors:members.length,visible,frameActors:initial.actors??0,dark:initial.dark,exact:true};
  fs.writeFileSync(path.join(base,'inventory/backlog.json'),JSON.stringify(result,null,2)+'\n');
  console.log('Backlog passed',result.revision,result.queued,packets);
 }finally{await browser.close();await transport.close();fs.rmSync(directory,{recursive:true})}
}
main().catch(e=>{console.error(stage,e.name,e.message?.match(/^[\w./-]{1,65}$/)?.[0],String(e.stack).split('\n').filter(x=>x.includes('backlog53.cjs')).map(x=>x.match(/\.cjs:\d+/)?.[0]).slice(0,3));process.exitCode=1});
