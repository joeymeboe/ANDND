'use strict';
// Supplemental recovery scenarios. The four end-to-end journeys use rendered
// controls throughout. Here the isolated transport also exercises service loss,
// deterministic faults and a real (test AVD only) Android boot.
const A=require('node:assert/strict'),{randomBytes}=require('node:crypto');
const {read,link,synced}=require('./house-oracle.cjs');
const token=()=>randomBytes(16).toString('hex');
const local=async(c,q)=>{
 const r=await c.page.evaluate(async({q,width})=>{
   const result=await DMConnect.play({...q,width},new AbortController().signal,()=>{});
   return {actor:result.actor,stamp:result.stamp,pending:!!result.pending,place:result.place,
     revision:result.revision,offers:result.actions.map(a=>({verb:a.verb,id:a.id})),prefs:result.rulePreferences};
 },{q,width:c.width});
 await c.page.waitForFunction(id=>!DMConnect.local.writing(id),q.play,{timeout:20000});
 return r;
};
const resume=(c,play)=>local(c,{op:'resume',play});
const desktop=(c,play)=>c.host.handle({op:'resume',play,width:c.width},true,2);
function reopenService(c,prepare){
 c.host.close();c.peer.close();
 if(prepare)prepare();
 const {desktop:directory,get,dm}=c;
 c.peer=get('offline/sync/desktop').open({directory,dm,generation:c.manifest.generation});
 c.host=get('session-desktop40').openCampaigns(directory,dm,c.runtime.Characters.house43);
}
async function bookmarks(c,ids){
 await c.page.evaluate(ids=>{
   localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify(ids));
   window.dispatchEvent(new Event('online'));
 },ids);
}
function choose(c,play,v,verb){
 const match=v.offers.filter(a=>a.verb===verb);
 A.equal(match.length,1);
 return local(c,{op:'choose',play,stamp:v.stamp,choice:match[0].id,operation:token()});
}
function align(c,play,v){
 const remote=desktop(c,play);
 A.equal(remote.revision,v.revision);A.equal(remote.actor,v.actor);A.equal(remote.stamp,v.stamp);
 A.equal(!!remote.pending,v.pending);A.equal(remote.place,v.place);
 return {revision:v.revision,actor:v.actor,stamp:v.stamp,pending:v.pending};
}
async function reboot(c){
 const {adb,shell,guard,sleep}=c;
 await c.close();guard();
 const boot=()=>shell('cat','/proc/sys/kernel/random/boot_id');
 const old=boot();A.match(old,/^[0-9a-f-]{36}$/);
 adb('reboot');await sleep(4000);
 let ready=false;
 for(let t=0;t<70&&!ready;t++){
   try{ready=shell('getprop','sys.boot_completed')==='1'&&boot()!==old}catch{}
   if(!ready)await sleep(1000);
 }
 A(ready,'AVD did not reboot');
 guard();
 // Android can remember a SIM data preference while airplane mode blocks
 // the radio. Assert the actual default network before starting the APK.
 const isolated=()=>/Active default network:\s*(none|null|0|-1)\b/i.test(shell('dumpsys','connectivity'));
 A(isolated(),'active default network after boot');
 shell('svc','data','disable');
 A.equal(shell('settings','get','global','wifi_on'),'0');
 A(isolated(),'network assigned after boot');
 shell('input','keyevent','KEYCODE_WAKEUP');shell('wm','dismiss-keyguard');
 // Wait for Android to finish its WebView provider change and user unlock.
 // Boot-completed can precede both on the API 35 image.
 let stable=0;
 for(let n=0;n<28&&stable<4;n++){
   const done=/Current WebView package .*\(.*[Ww]eb[Vv]iew/i.test(shell('dumpsys','webviewupdate'))&&
     /RUNNING_UNLOCKED/.test(shell('dumpsys','user'));
   stable=done?stable+1:0;await sleep(1000);
 }
 A.equal(stable,4,'WebView provisioning');
 c.report.reboot=true;
}
async function warm(c,play){
 const metrics=require('./house-metrics.cjs'),{shell,page:p}=c;
 await c.measure('before-background');c.guard();
 const processId=()=>shell('pidof',metrics.pkg);
 const before=processId(),prior=await read(c,play);
 A.match(before,/^\d+$/);
 shell('input','keyevent','KEYCODE_HOME');await c.sleep(450);
 const shown=await p.evaluate(()=>document.hidden);A(shown);
 const t=performance.now();
 const result=metrics.launch(shell('am','start','-W','-n',metrics.pkg+'/.MainActivity'));
 await p.waitForFunction(()=>!document.hidden&&DMConnect.local?.ready);
 A.equal(before,processId());A.deepEqual(await read(c,play),prior);
 c.report.foreground={...result,verifiedMs:Math.round(performance.now()-t),sameProcess:true};
 await c.measure('resumed');c.saveRun();
}
async function stage(c,id){
 c.report.at=id;c.saveRun();console.log('phase',id);
}
async function flight(c){
 const {plan:{play,draft},width,report:r}=c,second=c.second=token();
 await stage(c,'existing');
 const start=c.host.handle({op:'new',play,draft,width},true,2);
 const change=start.actions.find(a=>a.verb==='switch');
 A(change);
 const initial=c.host.handle({op:'choose',play,width,operation:token(),stamp:start.stamp,choice:change.id},true,2);
 A.equal(initial.revision,1);
 await c.launch(true,true);
 await bookmarks(c,[play]);
 await synced(c,[play]);
 const base=await resume(c,play);A.equal(base.stamp,initial.stamp);
 await c.launch(false,true);
 await synced(c,[play]);
 await c.shot('installed');
 await stage(c,'service-loss');
 // The bridge appears connected and sends successfully, but the mock
 // desktop is unavailable. No online result may be inferred from that.
 c.serviceDown=true;await link(c,true);
 await c.page.waitForFunction(()=>DMConnect.phase==='offline',null,{timeout:14000});
 A(r.stats.unreachable>0);
 await link(c,false);
 A(!await c.page.evaluate(p=>DMConnect.canAsk(p),play));
 A.deepEqual(await resume(c,play),base);
 const next=await choose(c,play,base,'switch');
 A.equal(next.revision,2);
 const rule=await local(c,{op:'rules',play,stamp:next.stamp,revision:0,operation:token(),values:{...next.prefs.values,fastRun:true}});
 A.notEqual(next.stamp,rule.stamp);A.equal(next.revision,rule.revision);A.equal(rule.prefs.values.fastRun,true);
 const held=await choose(c,play,rule,'use');A(held.pending);
 await stage(c,'new-offline');
 await c.page.evaluate(ids=>localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify(ids)),[play,second]);
 const fresh=await local(c,{op:'new',play:second,draft});A.equal(fresh.revision,0);
 const before=await Promise.all([read(c,play),read(c,second)]);
 A.equal(before[0].prefs.revision,1);
 await stage(c,'force-stop');
 await c.launch(false,false);
 await c.shot('queued');
 const verify=async()=>{
   A.deepEqual(await resume(c,play),held);A.deepEqual(await resume(c,second),fresh);
   A.deepEqual(await Promise.all([read(c,play),read(c,second)]),before);
 };
 await verify();r.cold=true;
 await warm(c,play);
 await stage(c,'boot');
 await reboot(c);
 await c.launch(false,false);await verify();r.coldAfterBoot=true;
 A.deepEqual(await resume(c,play),held);
 const cancelled=await choose(c,play,held,'cancel');A(!cancelled.pending);
 A.equal(cancelled.revision,held.revision+1);
 await stage(c,'lost-receipt');
 c.drop=true;c.serviceDown=false;
 await link(c,true);
 const deadline=performance.now()+23000;
 while(!r.lost&&performance.now()<deadline)await c.sleep(150);
 A(r.lost,'no desktop commit');
 await c.page.waitForFunction(()=>DMConnect.phase==='offline',null,{timeout:18000});
 const received=r.lost.play===play?cancelled:fresh;
 A([play,second].includes(r.lost.play));align(c,r.lost.play,received);
 A.equal(r.lost.stamp,(await read(c,r.lost.play)).digest);
 A(!await c.page.evaluate(id=>DMConnect.canAsk(id),r.lost.play));
 A.deepEqual(await resume(c,r.lost.play),received);
 const later=await choose(c,r.lost.play,received,'switch');
 A.equal(later.revision,received.revision+1);
 await stage(c,'automatic-reconnect');
 const when=performance.now();reopenService(c);c.serviceDown=false;
 await link(c,true);await synced(c,[play,second]);r.receiptMs=Math.round(performance.now()-when);
 reopenService(c);
 const expected=r.lost.play===play?[later,fresh]:[cancelled,later];
 r.restored=[];
 for(const [i,id] of [play,second].entries()){
   r.restored.push(align(c,id,expected[i]));
   A.deepEqual(await resume(c,id),expected[i]);
 }
 await stage(c,'review');
 const {stamp,actor}=expected[0];
 const check=await c.page.evaluate(q=>DMConnect.ask(q,new AbortController().signal),
  {op:'dm-review',play,stamp,actor,question:'Public fixture',typed:true});
 A(check.state==='unavailable'&&!check.used&&r.stats.reviews===1);
 A.deepEqual(await resume(c,play),expected[0]);
 const final=await choose(c,play,expected[0],'switch');
 await synced(c,[play]);r.onlineNext=align(c,play,final);
 await c.shot('synced');await c.measure('reconnected');
 r.finished=true;
}
// Inject an actual quota exception at transaction creation in only this
// fixture's worker. No writes, rows, callback values or save flags are faked.
function fullStorage(){
 const db=IDBDatabase.prototype,tx=db.transaction;
 globalThis.fixtureQuota={active:true,count:0};
 db.transaction=function(...args){
  if(fixtureQuota.active&&this.name==='andnd.house.saves.2'&&args[1]==='readwrite'){
   fixtureQuota.count++;
   throw new DOMException('Test device at quota','QuotaExceededError');
  }
  return Reflect.apply(tx,this,args);
 };
}
async function storage(c){
 const {play,draft}=c.plan,{report:r,width}=c;
 const {inspect,select}=require('./house-controls.cjs');
 await stage(c,'missing');
 await c.launch(true,false,true);await c.shot('no-pack');
 A.equal(r.stats.chunks,0);
 const initial=c.host.handle({op:'new',play,width,draft},true,2);
 // A second, clean phone copy can later discover a divergent desktop
 // checkpoint. The first, dirty slot must never upload to a legacy peer.
 const other=c.second=token(),standby=c.file('replica');
 const clean=c.host.handle({op:'new',play:other,width,draft},true,2);
 reopenService(c,()=>require('node:fs').cpSync(c.desktop,standby,{recursive:true,errorOnExist:true,force:false}));
 const lead=c.host.handle({op:'choose',play:other,width,stamp:clean.stamp,operation:token(),
   choice:clean.actions.find(a=>a.verb==='switch').id},true,2);
 await c.launch(false,true);
 await bookmarks(c,[play,other]);await synced(c,[play,other]);
 const cleanCP=await read(c,other);
 A.equal(c.engine.inspect(cleanCP).stamp,lead.stamp);
 await c.launch(false,false);
 await c.tap('#session-resume-0');await c.ready();
 const {worker}=c;let p=c.page;
 const v=await p.evaluate(inspect);A.equal(initial.stamp,v.stamp);
 const before=await read(c);
 await stage(c,'quota');
 await worker.evaluate(fullStorage);
 const change=v.actions.find(a=>a.verb==='switch');A(change);
 await select(c,v,change);
 await p.waitForSelector('#session-save-warning:enabled',{timeout:16000});
 r.message=await p.innerText('#session-save-warning');
 A.match(r.message,/free phone storage/i);
 A.equal(await p.evaluate(id=>DMConnect.local.failed(id),play),'LOCAL_QUOTA');
 A.equal(await p.evaluate(id=>DMConnect.canAsk(id),play),false);
 const pending=await p.evaluate(inspect);A.equal(pending.revision,v.revision+1);
 await c.shot('quota');r.failedWrites=await worker.evaluate(()=>fixtureQuota.count);A(r.failedWrites);
 // Read the two committed records even though the next write remains dirty.
 A.deepEqual(await read(c,play,true),before);
 await worker.evaluate(()=>{fixtureQuota.active=false});
 await c.tap('#session-save-warning');
 await p.locator('#session-save-warning').waitFor({state:'detached'});
 const after=await read(c);
 A.equal(after.revision,before.revision+1);
 A.equal(c.engine.inspect(after).stamp,pending.stamp);
 await stage(c,'quota-restart');
 await c.launch(false,false);await c.tap('#session-resume-0');await c.ready();
 A.equal((await c.page.evaluate(inspect)).stamp,pending.stamp);
 A.deepEqual(await read(c),after);
 await link(c,true);await synced(c,[play]);
 A.equal(desktop(c,play).stamp,pending.stamp);
 r.recovered=pending.stamp;
 await stage(c,'conflict');p=c.page;
 await link(c,false);
 // Force a true fork. A later prefix by itself is not a conflict.
 const here=await p.evaluate(inspect);
 const party=here.actions.find(a=>['follow','stay'].includes(a.verb))??here.actions.find(a=>a.verb==='group');
 A(party,'party action missing');
 await select(c,here,party);const branch=await require('./house-controls.cjs').settled(c,here);
 const retained=await read(c);
 A.equal(retained.revision,after.revision+1);
 A.equal(c.engine.inspect(retained).stamp,branch.stamp);
 const scene=desktop(c,play);
 const moved=c.host.handle({op:'choose',play,width,stamp:scene.stamp,operation:token(),
    choice:scene.actions.find(a=>a.verb==='switch').id},true,2);
 A.equal(moved.revision,pending.revision+1);
 A.notEqual(moved.stamp,branch.stamp);
 await link(c,true);
 await p.waitForFunction(id=>DMConnect.local.label(id).includes('Different desktop history'),play,{timeout:18000});
 A(!await p.evaluate(id=>DMConnect.canAsk(id),play));
 A.equal((await read(c)).digest,retained.digest);A.equal(desktop(c,play).stamp,moved.stamp);
 r.snapshotConflict=true;
 await c.shot('conflict-hold');
 await link(c,false);
 await c.launch(false,false);
 A.equal((await read(c)).digest,retained.digest);
 A.equal(desktop(c,play).stamp,moved.stamp);
 // Restore the isolated desktop from before its second slot advanced.
 // Give that slot a new legal history. Only a clean copy may request it.
 reopenService(c,()=>{c.desktop=standby});
 const alternative=clean.actions.find(a=>['group','follow','stay'].includes(a.verb));
 const alt=c.host.handle({op:'choose',play:other,width,stamp:clean.stamp,operation:token(),choice:alternative.id},true,2);
 A.notEqual(alt.stamp,lead.stamp);
 c.batchOnly=true;await link(c,true);
 await c.page.waitForFunction(id=>DMConnect.local.conflict(id),other,{timeout:18000});
 const status=await c.page.evaluate(id=>[DMConnect.local.label(id),DMConnect.canAsk(id)],other);
 A.match(status[0],/Two saves/);A.equal(status[1],false);
 A.equal((await read(c,other)).digest,cleanCP.digest);A.equal(desktop(c,other).stamp,alt.stamp);
 A.equal((await read(c)).digest,retained.digest);
 A(!await c.page.evaluate(id=>DMConnect.canAsk(id),play));
 await c.shot('conflict');
 await c.launch(false,false);
 await c.page.waitForFunction(id=>DMConnect.local.conflict(id),other);
 await c.page.waitForFunction(()=>document.querySelector('#session-state-1')?.textContent.includes('Two saves'));
 A.equal((await read(c,other)).digest,cleanCP.digest);A.equal((await read(c)).digest,retained.digest);
 await c.shot('preserved');
 r.conflict={phone:retained.digest,desktop:moved.stamp,clean:cleanCP.digest,alternative:alt.stamp,choiceRequired:true};
 r.finished=true;
}
module.exports={run:c=>c.name==='A'?flight(c):storage(c)};
