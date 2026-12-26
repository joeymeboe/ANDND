// Real signed-worker sources in an isolated Android WebView. All host I/O
// terminates at this temporary synthetic campaign, even when "online".
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto'),token=()=>randomBytes(16).toString('hex');
const base=process.env.ANDND_NATIVE_54;
assert(/^\/tmp\/andnd-native54-[a-zA-Z0-9]{6}$/.test(base)&&fs.realpathSync(base)===base);
const {open}=require('../../../tests/house41-android.cjs');
const campaign=base+'/isolated/desktop/campaign/';
const pack=require(campaign+'offline/pack/index.cjs');
const K=require(campaign+'game-runtime.cjs').Characters.house43.creator;
const draft=K.party(K.defaults('fighter'),K.defaults('wizard')),play=token(),second=token();
const desk=require(campaign+'session-desktop40.cjs'),dm=require(campaign+'dm-house43.cjs').open();
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'house42-')),raw=pack.compile(),{manifest}=raw;
const host=desk.openCampaigns(directory,dm,require(campaign+'game-runtime.cjs').Characters.house43);
const sync=require(campaign+'offline/sync/desktop.cjs').open({directory,dm,generation:manifest.generation});
let reviews=0,d,p,live=true,loss=false,reads=0,uploads=0,providers=0,stage='start';
function init(){
 window.ZeroLink={ready:()=>true,cancel(){},send(id,data){
   window.fixture(data).then(r=>window.andndZeroReply(id,r?JSON.stringify({...r,id}):''));return true;
 }};
}
async function launch(reset=false){
 await d?.close();
 d=await open({width:390,reset});p=d.page;
 p.on('pageerror',e=>console.error('script',e.name));
 await p.exposeFunction('fixture',async data=>{
   const q=JSON.parse(data);
   if(!live)return null;
   if(q.op==='hello')return {status:'ready',sync:2,batch:1,snapshot:q.snapshot===1?1:0,manifest,dm:48,ruleEffects:1,rules:1,routine:1,rolls:1};
   if(q.op==='house-read'){
     reads++;const chunks=[];
     for(let i=q.offset;i<manifest.size&&chunks.length<q.count;i+=manifest.chunkSize)chunks.push(pack.chunk(raw,q.generation,i));
     return {status:'house',chunks};
   }
   if(q.op==='sync'){
     const result=sync.handle(q);if(result.state==='held')console.log('Snapshot refused',result.reason);
     const one=process.argv[2]==='--pending-recovery'&&q.kind==='put'&&result.state==='ack';
     if(q.kind==='snapshot'||one){uploads++;if(loss&&(one||result.state==='backed')){loss=false;live=false;await new Promise(resolve=>setTimeout(resolve,150));return null}}
     return {status:'sync',sync:result};
   }
   if(q.op==='dm-review'){
     const v=host.handle({op:'resume',play:q.play,width:390},true,2);
     assert.equal(v.actor,q.actor);assert.equal(v.stamp,q.stamp);
     reviews++;return {status:'dm',dm:{state:'unavailable',used:false}};
   }
   providers++;return null;
 });
 await p.addInitScript(init);await p.reload();
}
async function cmd(q){
 return p.evaluate(async q=>{
   const id=q.play;
   if(q.op==='new')localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([...JSON.parse(localStorage.getItem('andnd.campaign.bookmarks.1')||'[]'),id]));
   const now=performance.now();
   const v=await DMConnect.play({...q,width:390},new AbortController().signal,()=>{});
   return {revision:v.revision,stamp:v.stamp,choice:v.actions.find(o=>o.verb==='switch')?.id,ms:Math.round(performance.now()-now)};
 },q);
}
const synced=id=>p.waitForFunction(id=>DMConnect.local?.label(id).includes('synced')&&DMConnect.canAsk(id),id,{timeout:110000});
async function main(){
 if(process.argv[2]==='--pending-recovery'){
   return require('../../../tests/house42-native-recovery.cjs')({
     campaign,directory,dm,host,manifest,launch,device:()=>d,synced,
     link(online,drop=false){live=online;loss=drop},
     mark(value){stage=value},
     stats:()=>({reads,uploads,providers,loss})
   });
 }
 const start=Date.now();
 const first=host.handle({op:'new',draft,play,width:390},true,2);
 await launch(true);
 stage='install';
 await p.evaluate(play=>{localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));DMConnect.refresh()},play);
 await synced(play);const setupMs=Date.now()-start;
 const base=await cmd({op:'resume',play});assert.equal(base.stamp,first.stamp);
 stage='disconnect';live=false;await p.evaluate(()=>window.dispatchEvent(new Event('offline')));
 assert.equal(await p.evaluate(id=>DMConnect.canAsk(id),play),false);
 const next=await cmd({op:'choose',play,stamp:base.stamp,choice:base.choice,operation:token()});
 const fresh=await cmd({op:'new',play:second,draft});
 assert.equal(next.revision,1);assert.equal(fresh.revision,0);
 stage='cold';
 await launch();await p.waitForFunction(()=>DMConnect.local?.ready&&!DMConnect.local.loading);
 console.log('cold state',await p.evaluate(ids=>[JSON.parse(localStorage.getItem('andnd.campaign.bookmarks.1')).length,ids.map(id=>DMConnect.local.label(id))],[play,second]));
 for(const [id,v] of [[play,next],[second,fresh]])assert.equal((await cmd({op:'resume',play:id})).stamp,v.stamp);
 stage='lost ack';live=loss=true;await p.evaluate(()=>DMConnect.refresh());
 for(let n=0;loss&&n<300;n++)await new Promise(resolve=>setTimeout(resolve,100));
 await p.waitForFunction(()=>DMConnect.phase==='offline');
 assert(!loss);stage='restore';live=true;await p.evaluate(()=>DMConnect.refresh());
 await synced(play);await synced(second);
 for(const [id,v] of [[play,next],[second,fresh]])assert.equal(host.handle({op:'resume',play:id,width:390},true,2).stamp,v.stamp);
 assert.equal(providers,0);assert(reads>0&&uploads>=2);
 const facts={api:35,width:390,webview:d.env.webview,reads,uploads,providers,forceStop:true,offlineSwitch:true,secondPlay:true,lostAck:true,matchedHeads:2,isolated:true,inputs:require(process.env.ANDND_NATIVE_54+'/inputs.json').artifacts};
 fs.writeFileSync('private/architecture-audit/5.4/inventory/native-lifecycle.json',JSON.stringify(facts,null,2)+'\n');
 console.log('PASS native lifecycle, two verified heads');
}
main().catch(e=>{console.error('HOLD',stage,e.name,String(e.message).slice(0,90),reads,uploads,awaitStatus());process.exitCode=1}).finally(async()=>{await d?.close();sync.close();host.close();fs.rmSync(directory,{recursive:true,force:true})});
function awaitStatus(){return {live,providers,loss}}
