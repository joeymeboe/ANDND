// Offline pressure check for the current admitted room projections. All
// responses, ephemeral transport material and route identities stay in memory.
// Only the disposable owner-only journal may contain a checkpoint on disk.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{webcrypto}=require('node:crypto');
const {gunzipSync,gzipSync}=require('node:zlib');
const {DMLink:L}=require('../campaign/game-runtime.cjs');
const desktop=require('../campaign/session-desktop40.cjs');
const reader=require('../campaign/dm-session40.cjs'),room=require('../campaign/room-session40.cjs');
const json=x=>Buffer.from(JSON.stringify(x));
const check=ok=>{if(!ok)throw Error('Check failed')};
const sequence=(n,length)=>n.toString(16).padStart(length,'0');
const pages=bytes=>Math.ceil(4*Math.ceil(bytes/3)/5200);
let stage='open';

// One representative route to each room, then each currently offered
// directed arrival from that room. Never read or synthesize unoffered exits.
function largest(dm,world,start,width,first){
 let best=null,cases=0,charts=0;
 const initial=dm.scene(start);
 const group=initial.actions.find(a=>a.verb==='group');check(group);
 const next=(s,id)=>dm.choose(s,{head:dm.head(s),id});
 const counts=[];
 function inspect(s,ids,presentation){
   const {frame,chart}=presentation||world.present(s,{width});
   if(frame){check(frame.width===width);cases++}
   else{check(chart);charts++}
   const map=json({frame,chart});
   if(!best||map.length>best.map.length)best={map,ids};
 }
 for(const grouped of [false,true]){
   const root=grouped?next(start,group.id):start,ids=grouped?[group.id]:[];
   const queue=[{s:root,ids}],seen=new Set([initial.at[initial.actor]]);
   let directions=0;
   inspect(root,ids,grouped?null:first);
   for(const item of queue){
     const scene=dm.scene(item.s);
     for(const a of scene.actions){
       if(a.verb!=='go'&&a.verb!=='encounter')continue;
       const s=next(item.s,a.id),ids=item.ids.concat(a.id);
       inspect(s,ids);
       if(a.verb==='go'){
         directions++;
         if(!seen.has(a.destination)){seen.add(a.destination);queue.push({s,ids})}
       }
     }
   }
   counts.push({rooms:seen.size,directions});
 }
 // Match the admitted cohort in world-session40. One guarded route and
 // its destination are withheld on this revision even after discovery.
 const catalog=dm.catalog();
 check(counts.every(c=>c.rooms===catalog.places.length-1&&c.directions===2*(catalog.routes.length-1)));
 check(best.ids.length>0);
 return {best,counts,cases,charts};
}

// Real desktop paging and authenticated envelopes. No shared folder, real
// pairing code, credential store, network, Android process or browser.
async function connect(session){
 const key=await webcrypto.subtle.generateKey({name:'AES-GCM',length:128},false,['encrypt','decrypt']);
 let ask='',reply='',serial=0,view=null,handled=0,maxAsk=0,maxReply=0,maxPlain=0;
 const channel=desktop.serve({key,box:{read:()=>ask,write:v=>{reply=v}},session:{
   handle(q){handled++;view=session.handle(q);return view},close:()=>session.close()
 }});
 async function exchange(message,ignore=false){
   const id=sequence(++serial,40);
   ask=await L.seal(key,'ask',{id,...message});reply='';
   check(ask.length<=8192);maxAsk=Math.max(maxAsk,ask.length);
   await channel.poll();
   if(ignore){check(reply==='');return}
   check(reply&&reply.length<=8192);
   const result=await L.open(key,'reply',reply);
   check(result.id===id);
   const plain=json(result).length;
   check(plain<=6000&&reply.length===Math.ceil((plain+28)*4/3));
   maxReply=Math.max(maxReply,reply.length);maxPlain=Math.max(maxPlain,plain);
   return result;
 }
 const ready=await exchange({kind:'campaign-pair',version:1});
 check(ready.kind==='campaign-ready'&&L.hex(ready.pair,40));
 const pair=ready.pair;
 const more=(token,n,ignore)=>exchange({kind:'more',pair,token,n},ignore);
 async function read(request,gzip,drop=false){
   const before=handled;
   const first=await exchange({kind:'campaign',pair,request,gzip});
   const raw=json(view),{token,count,compressed}=first;
   check(raw.length<=192000&&L.hex(token,40)&&first.kind==='page'&&first.n===0);
   check(Number.isInteger(count)&&count>=2&&count<=52);
   check(compressed===(gzip&&raw.length>3700));
   const packed=compressed?gzipSync(raw):raw;
   check(count===pages(packed.length));
   if(drop)return {raw,token,count};
   // An out-of-order continuation cannot spend the expected page.
   await more(token,2,true);
   let encoded='',wire=0;
   for(let n=0;n<count;n++){
     const packet=n?await more(token,n):first;
     check(packet.kind==='page'&&packet.n===n&&packet.count===count&&packet.token===token);
     check(packet.compressed===compressed&&packet.data.length>0&&packet.data.length<=5200);
     check(n===count-1||packet.data.length===5200);
     encoded+=packet.data;
     wire+=Math.ceil((json(packet).length+28)*4/3);
   }
   check(encoded===packed.toString('base64'));
   const decoded=Buffer.from(encoded,'base64');
   check((compressed?gunzipSync(decoded,{maxOutputLength:192000}):decoded).equals(raw));
   await more(token,count-1,true);
   check(handled===before+1);
   return {raw,stats:{bytes:packed.length,pages:count,sealedChars:wire}};
 }
 return {read,discarded:token=>more(token,1,true),close:()=>channel.close(),
   stats:()=>({maxAsk,maxPlain,maxReply})};
}

async function measure(directory,width){
 let session,channel;
 try{
   stage='rank';
   const dm=reader.open(),world=room.open(dm);
   let start;
   // Pin only the fixture's initial random seed. All decisions, snapshots,
   // head checks, journal writes and cold restoration use production code.
   session=desktop.open(directory,{...dm,start(input){return start=dm.start({...input,seed:1832})}},world);
   const base={play:sequence(width,32),width};
   let view=session.handle({...base,op:'new',draft:null});
   const {best,counts,cases,charts}=largest(dm,world,start,width,view);
   stage='approach';
   let lost;
   for(const [i,choice] of best.ids.entries()){
     check(view.actions.some(a=>a.id===choice));
     const request={...base,op:'choose',operation:sequence(i+1,32),stamp:view.stamp,choice};
     if(i+1<best.ids.length)view=session.handle(request);
     else{
       stage='drop';
       channel=await connect(session);
       lost=await channel.read(request,true,true);
     }
   }
   const expected=JSON.parse(lost.raw);
   check(expected.revision===view.revision+1&&expected.stamp!==view.stamp);
   check(json({frame:expected.frame,chart:expected.chart}).equals(best.map));
   const before=channel.stats();
   channel.close();channel=session=null;
   stage='recover';
   const fresh=reader.open();
   session=desktop.open(directory,fresh,room.open(fresh));
   channel=await connect(session);
   await channel.discarded(lost.token);
   const resume={...base,op:'resume'};
   const zip=await channel.read(resume,true),plain=await channel.read(resume,false);
   check(zip.raw.equals(lost.raw)&&plain.raw.equals(lost.raw)&&zip.stats.pages===lost.count);
   const after=channel.stats();
   const limits=Object.fromEntries(Object.keys(before).map(k=>[k,Math.max(before[k],after[k])]));
   check(session.bookmarks().length===1&&session.bookmarks()[0].revision===expected.revision);
   return {width,counts,frames:cases,charts,mapBytes:best.map.length,
     fullBytes:lost.raw.length,gzip:zip.stats,plain:plain.stats,...limits};
 }finally{if(channel)channel.close();else session?.close()}
}

async function run(){
 const dir=fs.mkdtempSync(path.resolve(__dirname,'../private/world-payload40-'));
 const results=[];
 try{
   for(const w of [320,390])results.push(await measure(path.join(dir,String(w)),w));
 }finally{fs.rmSync(dir,{force:true,recursive:true})}
 for(const r of results)console.log('PASS',JSON.stringify(r));
 console.log('PASS peak arrival reply interrupted after page one, cold resume exact with gzip and plain pages, one commit per choice');
 console.log('PASS stale, out-of-order and completed continuations ignored, private disposable journals removed');
}
run().catch(e=>{
 const lines=[...String(e.stack).matchAll(/world-payload40\.cjs:(\d+)/g)].map(m=>m[1]).slice(0,5);
 console.error('HOLD',stage,lines.join(','));process.exitCode=1;
});
