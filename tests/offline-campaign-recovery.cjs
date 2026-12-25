'use strict';
// Synthetic data only. Use the installed worker reader and the desktop protocol.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const api=require('../campaign/offline/pack/index.cjs');
const bundle=require('../campaign/offline/runtime/bundle.cjs');
const {open}=require('../campaign/offline/sync/sqlite.cjs');
const {bind}=require('../campaign/offline/sync/engine.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const K=C.house43.creator;
const {generation}=api;
async function test(){
 require('../tools/architecture_audit/guidance/gate.cjs').requireGate('worker');
 const src=bundle.build(),shell={crypto:require("node:crypto").webcrypto};
 require('node:vm').compileFunction(src,['globalThis'])(shell);
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'campaign-recovery-'));
 const directory=path.join(root,'desktop'),mobile=path.join(root,'mobile');
 const play='6'.repeat(32),draft=K.party(K.defaults('wizard'),K.defaults('fighter'));
 const transport=require('../campaign/offline/transport.cjs').open({directory});
 let app,store,host;
 try{
  let manifest;for(let i=0;i<6&&!manifest;i++)manifest=await transport.hello();assert(manifest);
  const bytes=Buffer.alloc(manifest.size);
  for(let offset=0;offset<bytes.length;){
   const reply=await transport.handle({op:'house-read',v:2,generation,offset,count:16});
   assert(reply?.chunks?.length);
   for(const row of reply.chunks){const data=api.decode(row,offset);data.copy(bytes,offset);offset+=data.length}
  }
  const start=()=>{
   app=shell.HouseRuntime.install(bytes,manifest);
   assert(app.mineReady);store=open(mobile);
   return app.sync({generation,store});
  };
  let phone=start();
  const create={op:'new',campaign:'mine',play,width:320,operation:'a'.repeat(32),draft};
  assert.throws(()=>phone.play({...create,campaign:'unknown'}));assert.equal(store.read(play),null);
  const view=phone.play(create),first=phone.checkpoint(play);
  assert.equal(first.snapshot.state.play.campaign,'mine');assert.equal(first.revision,0);
  assert.equal(phone.status(play).pending,1);
  const send=async q=>{const r=await transport.handle(q);assert.equal(r?.status,'sync');return r.sync};
  const q=phone.request(play),receipt=await send(q);
  assert.equal(receipt.state,'ack');
  app.close();store.close();phone=start();
  assert.equal(phone.play({op:'resume',play,width:320}).stamp,view.stamp);
  assert.deepEqual(phone.request(play),q);
  assert.deepEqual(await send(q),receipt);
  phone.receive(q,receipt);
  await phone.sync(play,send);
  assert.equal(phone.status(play).state,'synced');
  const dm=require('../campaign/dm-house43.cjs').open();
  const engine=bind(dm,generation);
  assert.equal(engine.inspect(first).stamp,view.stamp);
  host=require('../campaign/session-desktop40.cjs').openCampaigns(directory,dm,C.house43);
  assert.equal(host.handle({op:'resume',play,width:320}).stamp,view.stamp);
  // A foreign campaign at an otherwise identical seed, party and empty history is a fork.
  const other=engine.entry(null,{op:'new',play,width:320,operation:'c'.repeat(32),seed:first.snapshot.state.play.seed,draft}).next;
  const common=require('../campaign/offline/sync/common.cjs'),wire=common.encode(other);
  while(!phone.branches(play).remote){
   const get=phone.request(play);assert.equal(get.kind,'get');
   const part=common.slice(wire,get.offset,get.page);
   const more=phone.receive(get,{state:'checkpoint',...part});
   if(!more)break;
  }
  assert.equal(phone.branches(play).remote?.digest,other.digest);
  assert.equal(phone.branches(play).local.digest,first.digest);
  phone.resolve(play,'phone',other.digest);
  assert.equal(phone.branches(play).backups.at(-1).remote.digest,other.digest);
  assert.equal(phone.checkpoint(play).digest,first.digest);
  let cp,id;
  const full=process.argv.includes('--finish54');
  if(full){
   const raw=fs.readFileSync('private/architecture-audit/5.4/inventory/finish.json','utf8');
   const last=JSON.parse(fs.readFileSync('private/architecture-audit/5.4/inventory/checkpoints.json','utf8')).at(-1);
   id=JSON.parse(raw).data.local.play;
   store.write(id,null,raw);
   cp=phone.checkpoint(id);
   assert(last.label==='finish'&&last.digest===cp.digest&&last.revision===cp.revision);
   assert.equal(engine.inspect(cp).stamp,phone.play({op:'resume',play:id,width:320}).stamp);
  }else{
  const route=require('../tools/architecture_audit/code/journey54.cjs').fixture({},dm);
  route.train();route.reach('mine-den-patrol-charge');route.resume();
  id=route.input.play;const {seed,partyBuild}=route.input;
  const operation=n=>n.toString(16).padStart(32,'0');
  cp=phone.commit({op:'new',campaign:'mine',play:id,width:390,operation:operation(1),draft:partyBuild,seed});
  for(const [n,choice]of route.commands.entries()){
   const {stamp}=engine.inspect(cp);
   const {advance}=route.state.play.history[n];
   cp=phone.commit({op:'choose',play:id,width:390,operation:operation(n+2),stamp,choice,routine:0,...advance?{advance}:{}});
  }
  assert(cp.snapshot.state.play.fight);
  assert.equal(cp.snapshot.head,dm.head(route.state));
  }
  app.close();store.close();phone=start();
  const before=phone.play({op:'resume',play:id,width:390});
  // Exercise the production compressed snapshot on a separate empty
  // desktop, plus an interrupted receipt, without erasing the batch case.
  const copy=store.read(id),independent=require('../campaign/offline/sync/desktop.cjs').open({directory:path.join(root,'other'),dm,generation});
  try{
   const disk=new Map(),outbox=new Function(fs.readFileSync(require.resolve('../campaign/offline/sync/snapshot-worker.js'),'utf8')+';return SnapshotOutbox')();
   const storage=(_,cb)=>new Promise(done=>{
    const key=x=>JSON.stringify(x);
    const get=k=>{const r={result:structuredClone(disk.get(key(k)))};queueMicrotask(()=>r.onsuccess?.());return r};
    cb({get,put:(v,k)=>disk.set(key(k),structuredClone(v)),delete:k=>disk.delete(key(k))},done);
   });
   const start=()=>outbox(storage,{generation:shell.HouseRuntime.pack.journalGeneration,...shell.HouseRuntime.pack.identity});
   let backup=start(),accepted=false;
   for(let i=0;i<256&&!accepted;i++){
    const req=await backup.request(id,copy);
    const r=independent.handle(req);
    assert.notEqual(r.state,'held');
    if(r.state==='backed'){
     backup=start();
     const retry=await backup.request(id,copy);assert.deepEqual(req,retry);
     assert.deepEqual(independent.handle(retry),r);
    }
    const result=await backup.receive(req,r,copy);
    if(result.after){
     const acceptedData=JSON.parse(result.after).data;
     assert.equal(acceptedData.local.digest,cp.digest);
     assert.equal(acceptedData.queue.length,0);accepted=true;
    }
   }
   assert(accepted);assert.equal(store.read(id),copy);
  }finally{independent.close()}
  await phone.sync(id,send,true);
  assert.equal(phone.status(id).state,'synced');
  assert.equal(host.handle({op:'resume',play:id,width:390}).stamp,before.stamp);
  return {snapshotReplay:true,route:cp.revision,combatRestored:!full,finishRestored:full,installedFiles:manifest.files.length,receiptReplay:true,coldResume:true,desktopStamp:true,foreignHistoryHeld:true};
 }finally{host?.close();app?.close();store?.close();await transport.close();fs.rmSync(root,{recursive:true,force:true})}
}
module.exports=test;
if(require.main===module)test().then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e.stack.split('\n').filter(s=>s.includes(' at ')).slice(0,8).join('\n'));process.exitCode=1});
