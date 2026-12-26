// #41.3.3 and #42.4.3. Called only from the disposable native54 fixture.
// The archived QA journal is read-only. No enrolled app, feed or provider.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {seed}=require('./world75-house-fixture.cjs');
module.exports=async function recovery(env){
 const {campaign,directory,dm,host,manifest,launch,device,synced,link,mark}=env;
 const source=name=>require(campaign+name+'.cjs');
 const journal=source('session-journal40').open(directory);
 const engine=source('offline/sync/engine').bind(dm,manifest.generation);
 let at;
 try{
   mark('verify recorded pending decision');
   at=dm.withPriorContent(previous=>seed(previous,source('offline/sync/engine').bind(previous,manifest.generation),journal,'B',50));
 }finally{journal.close()}
 const {play,cp}=at;
 assert.equal(cp.revision,156);
 const {view,stamp}=engine.inspect(cp);
 assert(view.pending);
 const yes=view.actions.filter(a=>a.verb==='confirm');
 assert.equal(yes.length,1);
 const confirm={op:'choose',play,width:390,stamp,choice:yes[0].id,operation:randomBytes(16).toString('hex')};
 const expected=engine.entry(cp,confirm).next,after=engine.inspect(expected);
 assert(!after.view.pending&&expected.revision===157);
 // Four awards per actor are not assumed. Preserve the actual earned level.
 const levels=s=>['hero','ally'].map(k=>dm.member(s,k).level);
 const party=levels(after.state);
 assert.deepEqual(party,levels(engine.inspect(cp).state));
 const get=async q=>device().page.evaluate(async q=>{
   const v=await DMConnect.play(q,new AbortController().signal,()=>{});
   return {rev:v.revision,stamp:v.stamp,actor:v.actor,pending:v.pending,level:v.sheet.level,
     confirm:v.actions.filter(a=>a.verb==='confirm').map(a=>a.id)};
 },q);
 const resume=()=>get({op:'resume',play,width:390});
 async function restart(){
   await launch(false);
   const p=device().page;
   await p.waitForFunction(()=>DMConnect.local?.ready&&!DMConnect.local.loading,null,{timeout:70000});
   assert.equal(await p.evaluate(id=>DMConnect.canAsk(id),play),false);
   return resume();
 }
 mark('download disposable save');
 await launch(true);
 await device().page.evaluate(id=>{localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([id]));DMConnect.refresh()},play);
 await synced(play);
 const before=await resume();
 assert.equal(before.stamp,stamp);
 assert.deepEqual(before.confirm,[confirm.choice]);
 assert(before.rev===156&&before.pending);
 mark('pending cold restart');
 link(false);
 await device().page.evaluate(()=>window.dispatchEvent(new Event('offline')));
 assert.deepEqual(await restart(),before);
 mark('confirm offline once');
 const result=await get(confirm);
 assert(result.rev===157&&!result.pending&&result.stamp===after.stamp);
 await device().page.waitForFunction(id=>!DMConnect.local.writing(id),play);
 mark('resolved cold restart');
 assert.deepEqual(await restart(),result);
 mark('lost acknowledgement');
 link(true,true);
 await device().page.evaluate(()=>DMConnect.refresh());
 // The phase is already offline at the start of the reconnect. Await the
 // actual committed upload before checking that its dropped receipt was seen.
 for(let n=0;env.stats().loss&&n<300;n++)await new Promise(r=>setTimeout(r,100));
 assert(!env.stats().loss);
 await device().page.waitForFunction(()=>DMConnect.phase==='offline',null,{timeout:90000});
 mark('reconnect');
 link(true);
 await device().page.evaluate(()=>DMConnect.refresh());
 await synced(play);
 const backup=host.handle({op:'resume',play,width:390},true,2);
 assert.equal(backup.stamp,result.stamp);
 assert.equal(backup.revision,157);
 const saved=source('session-journal40').open(directory);
 try{
   const restored=saved.read(play);
   assert.equal(restored.revision,157);
   assert.equal(restored.snapshot.head,expected.snapshot.head);
   assert.deepEqual(restored.snapshot.effects,expected.snapshot.effects);
   assert.deepEqual(restored.snapshot.state.play.awards,expected.snapshot.state.play.awards);
   assert.deepEqual(restored.snapshot.state.play.dice,expected.snapshot.state.play.dice);
 }finally{saved.close()}
 const stats=env.stats();
 assert(!stats.providers&&stats.reads>0&&stats.uploads>0);
 const proof={inputs:require(process.env.ANDND_NATIVE_54+'/inputs.json').artifacts,
   api:35,width:390,webview:device().env.webview,checkpoints:[156,157],party,
   offlineForceStops:2,inputsApplied:1,reconciled:true,headAndEffects:true,lostReceipt:true,...stats};
 const out=path.resolve('private/death-house-offline/r3/4.3');
 fs.mkdirSync(out,{recursive:true,mode:0o700});
 fs.writeFileSync(path.join(out,'recovery.json'),JSON.stringify(proof,null,2)+'\n',{mode:0o600});
 console.log('PASS Android B156 to B157, both cold starts and the reconnected backup');
};
