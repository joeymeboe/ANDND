'use strict';
// #43.3.3 and 3.4. One synthetic worker journey, uploaded to a disposable
// desktop journal. Each side observes its own projected frames in a separate
// browser origin. No server, enrollment, external network or existing saves.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {chromium}=require('playwright');
const load=id=>require('../campaign/'+id+'.cjs');
const pack=load('offline/pack/index'),{Characters:C}=load('game-runtime'),K=C.house43.creator;
const traveler=role=>K.adjust({...K.defaults(role),origin:'Elf'});
const draft=K.party(traveler('fighter'),{...traveler('wizard'),name:'Mira'});
const source=load('offline/runtime/bundle').build(),shell={};
vm.compileFunction(source,['globalThis'])(shell);
const compiled=pack.compile(),{generation}=compiled.manifest;
const runtime=shell.HouseRuntime.install(compiled.bytes,compiled.manifest);
const dm=load('dm-house43').open(),wire=load('session-zero44').playReply;
const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-room-pair-'));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const client=['room-mesh','room-memory'].map(n=>fs.readFileSync(path.join(__dirname,'../game/'+n+'.js'),'utf8')).join('\n;\n');
const graphics={graphics:true,orbit:2,routine:true,rolls:true,door:true};
const summary={workerSha256:digest(source),clientSha256:digest(client),paired:0,pairedWithMemory:0,
  fastDoors:0,ackRetries:0,largestWrappedReply:0,journeys:[]};
const primary='a'.repeat(32),secondary='b'.repeat(32),token='0'.repeat(32);
let serial=0,store,desktop,server,browser,phone,localPage,deskPage;
const op=()=>(++serial).toString(16).padStart(32,'0');
const clone=x=>JSON.parse(JSON.stringify(x));
async function clientPage(ctx,id){
 const page=await ctx.newPage(),url='https://'+id+'.invalid/';
 await page.route(url,req=>req.fulfill({contentType:'text/html',body:'<!doctype html>'}));
 await page.goto(url);
 await page.addScriptTag({content:client});
 return page;
}
async function observe(page,play,v,prior){
 const {revision,actor,stamp,pending,encounter,paused,outcome,rulePreferences}=v;
 const frame=v.frame?.floor&&{orbit:v.frame.orbit,floor:v.frame.floor};
 const json=JSON.stringify({play,prior,v:{revision,actor,stamp,pending,encounter,paused,outcome,rulePreferences,frame}});
 return page.evaluate(async text=>{
   const {play,v,prior}=JSON.parse(text);
   const task=RoomMemory.observe(play,v,prior),now=RoomMemory.immediate(play,v),rows=await task;
   async function hash(bytes){
     const h=await crypto.subtle.digest('SHA-256',bytes);
     return Array.from(new Uint8Array(h),b=>b.toString(16).padStart(2,'0')).join('');
   }
   const fingerprints=tiles=>Promise.all(tiles.map(async({x,y,data,cuts})=>
     [x,y,await hash(data),cuts?await hash(cuts):null]));
   const settled=await fingerprints(rows);
   const known=new Set(settled.map(t=>JSON.stringify(t)));
   for(const t of await fingerprints(now))if(!known.has(JSON.stringify(t)))throw Error('Stale immediate fragment');
   return {count:rows.length,immediate:now.length,
     sha256:await hash(new TextEncoder().encode(JSON.stringify(settled)))};
 },json);
}
function hosted(play,width,q={op:'resume'}){
 const raw=wire(desktop,token,{play,width,magic:1,orbit:1,floor:1,routine:1,rolls:1,...q});
 const size=Buffer.byteLength(raw);
 assert(size<=8388608);summary.largestWrappedReply=Math.max(summary.largestWrappedReply,size);
 return JSON.parse(raw).view;
}
function equal(a,b,where){
 assert(a.count===b.count&&a.sha256===b.sha256,where+' memory mismatch');
}
async function journey(play,width){
 const queued=[];
 const read=q=>phone.play({play,width,...q},graphics);
 let v,seen,remote;
 async function accept(q){
   v=read(q);
   if(v.frame?.vector===1)summary.fastDoors++;
   seen=await observe(localPage,play,v,q.stamp);
   queued.push({stamp:v.stamp,revision:v.revision,actor:v.actor,prior:q.stamp,seen});
 }
 async function choose(a){
   assert(a,'Missing offered choice');
   await accept({op:'choose',stamp:v.stamp,operation:op(),choice:a.id});
   if(v.pending)await choose(v.actions.find(x=>x.verb==='confirm'));
 }
 function den(){
   const {state,head}=phone.checkpoint(play).snapshot;
   const go=runtime.dm.scene(runtime.dm.restore(state,head)).actions.find(a=>a.op==='go'&&a.destination==='den');
   return go&&v.actions.find(a=>a.verb==='go'&&a.id===go.id);
 }
 async function flush(dropLast=false){
   for(let i=0;i<128;i++){
     const q=clone(phone.request(play));
     const answer=clone(server.handle(q));
     if(answer.state==='ack'){
       if(dropLast&&queued.length===1){
         // The host committed the last decision. Withhold the reply and
         // retry the exact outbox operation, never the gameplay action.
         const retry=clone(phone.request(play));
         assert(digest(JSON.stringify(retry))===digest(JSON.stringify(q)));
         assert(digest(JSON.stringify(server.handle(retry)))===digest(JSON.stringify(answer)));
         summary.ackRetries++;
       }
       const next=queued.shift();
       remote=hosted(play,width);
       assert(next&&next.stamp===remote.stamp&&next.actor===remote.actor&&next.revision===remote.revision,
         'Desktop accepted a different decision');
       const output=await observe(deskPage,play,remote,next.prior);
       equal(output,next.seen,'paired revision '+next.revision);
       assert(output.immediate===next.seen.immediate,'different immediate coverage');
       summary.paired++;if(output.count)summary.pairedWithMemory++;
     }
     if(!phone.receive(q,answer))break;
   }
   assert(!queued.length&&phone.status(play).state==='synced');
 }
 // Only the fixture supplies a fixed seed. The worker owns all outcomes.
 phone.commit({op:'new',play,width,operation:op(),draft:clone(draft),seed:42});
 await accept({op:'resume'});
 assert(!seen.count,'another save supplied the first view');
 for(let i=0;i<4&&!den();i++)await choose(v.actions.find(a=>a.verb==='go'&&a.label.startsWith('Go')));
 assert(den()&&v.frame?.floor);
 await flush();
 const before=remote.stamp;
 await choose(den());
 const arrival=seen;
 assert(arrival.count&&arrival.immediate,'no witnessed departure tiles');
 await choose(v.actions.find(a=>a.verb==='go'&&/main hall/i.test(a.label)));
 const back=seen;
 assert(back.count&&back.immediate&&arrival.sha256!==back.sha256,'no distinct return');
 assert(phone.status(play).pending===4&&hosted(play,width).stamp===before,'desktop moved while offline');
 const ctx=localPage.context();
 await localPage.close();localPage=await clientPage(ctx,'worker');
 equal(await observe(localPage,play,read({op:'resume'})),back,'offline reopen');
 await flush(play===primary);
 equal(await observe(localPage,play,read({op:'resume'})),back,'after reconnect');
 const result={width,arrival,back,offlineDecisions:4};
 summary.journeys.push(result);
 if(play===secondary)return;
 await choose(v.actions.find(a=>a.verb==='switch'));
 assert(v.actor==='ally'&&!seen.count,'unobserved companion geometry');
 // The hero still occupies the den threshold. The companion uses the
 // hall's actual return offer and recalls it from the other side.
 for(let i=0;i<4&&!/main hall/i.test(v.place);i++)
   await choose(v.actions.find(a=>a.verb==='go'&&a.label.startsWith('Go')));
 assert(/main hall/i.test(v.place));
 await choose(v.actions.find(a=>a.verb==='go'&&a.label.startsWith('Return')));
 assert(seen.count,'missing companion memory');
 result.companion=seen;
 await choose(v.actions.find(a=>a.verb==='switch'));
 assert(v.actor==='hero');equal(seen,back,'observer return');
 await flush();
 // Two legitimate children of the same checkpoint. One follows a passage
 // and one changes observers twice. Their revision and final actor match.
 const base=v.revision;
 await choose(den());
 const branch=seen;
 assert(branch.count&&v.revision===base+2);
 let desk;
 for(let i=0;i<2;i++){
   const prior=remote.stamp,choice=remote.actions.find(a=>a.verb==='switch').id;
   remote=hosted(play,width,{op:'choose',operation:op(),stamp:prior,choice});
   desk=await observe(deskPage,play,remote,prior);
 }
 assert(remote.stamp!==v.stamp&&remote.actor===v.actor&&remote.revision===v.revision);
 equal(desk,back,'desktop fork');assert(desk.sha256!==branch.sha256);
 await phone.sync(play,q=>clone(server.handle(clone(q))));
 assert(phone.status(play).state==='conflict');
 const forks=phone.branches(play);assert(forks.common.revision===base);
 phone.resolve(play,'phone',forks.remote.digest);
 equal(await observe(localPage,play,read({op:'resume'})),branch,'retained phone branch');
 phone.resolve(play,'desktop',forks.remote.digest);
 await phone.sync(play,q=>clone(server.handle(clone(q))));
 const selected=read({op:'resume'});
 assert(selected.stamp===remote.stamp&&phone.status(play).state==='synced');
 const restored=await observe(localPage,play,selected);
 assert(!restored.count&&!restored.immediate,'unwitnessed fork borrowed the previous branch');
 equal(await observe(localPage,play,v),branch,'archived phone branch');
 result.fork={revision:remote.revision,local:branch,desktop:desk,unknownBranchTiles:restored.count};
}
async function run(){
 const directory=path.join(root,'desktop');
 store=load('offline/sync/sqlite').open(path.join(root,'worker'));
 phone=runtime.sync({generation,store});
 desktop=load('session-desktop40').openCampaigns(directory,dm,C.house43);
 server=load('offline/sync/desktop').open({directory,dm,generation});
 browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
 const ctx=await browser.newContext({offline:true});
 localPage=await clientPage(ctx,'worker');deskPage=await clientPage(ctx,'desktop');
 await journey(primary,320);await journey(secondary,390);
 assert(summary.ackRetries===1&&summary.pairedWithMemory>0);
 console.log(JSON.stringify(summary,null,2));
}
run().catch(e=>{
 console.error(e.name,e.code==='ERR_ASSERTION'?e.message:'',
   e.stack.split('\n').filter(l=>l.trim().startsWith('at ')).slice(0,6).join('\n'));
 process.exitCode=1;
}).finally(async()=>{
 await browser?.close();runtime.close();server?.close();desktop?.close();store?.close();
 fs.rmSync(root,{recursive:true,force:true});
});
