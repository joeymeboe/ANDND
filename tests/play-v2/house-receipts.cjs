'use strict';
// Model exactly one paused journal compare-and-swap. Only the worker can
// consume a receipt. A new transfer or a new connection must make a new call.
const A=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../../game/house-offline.js'),'utf8');
async function trial(reset){
 const play='5'.repeat(32),generation='6'.repeat(64),manifest={generation};
 const sent=[],applied=[];
 let local,done,fail;
 const finished=new Promise((r,j)=>{done=r;fail=j});
 const until=setTimeout(()=>fail(Error('receipt drain stalled')),4000);
 const pending=n=>({ready:true,state:n?'pending':'synced',pending:n});
 const request=i=>({op:'sync',kind:'snapshot',play,generation,offset:0,data:'part-'+i,transfer:String(i).repeat(64)});
 class Worker{
   postMessage(q){
    const answer=d=>queueMicrotask(()=>this.onmessage({data:{id:q.id,ok:true,generation,ready:true,extended:true,...d}}));
    if(q.op==='load')return answer({value:[play]});
    if(q.op==='status')return answer({status:pending(2)});
    if(q.op==='request')return answer({value:request(applied.length<2?1:2)});
    A.equal(q.op,'receive');A.equal(q.request.transfer,q.reply.transfer);
    applied.push(q.reply.receipt);
    if(applied.length===1){
      if(reset){local.suspend();local.refresh(manifest,true,true,true)}
      return answer({value:true});
    }
    const left=3-applied.length;
    answer({value:!!left,status:pending(left)});
    if(!left)setTimeout(done,0);
   }
 }
 const prefs=new Map([['andnd.campaign.bookmarks.1',JSON.stringify([play])]]);
 const ctx=vm.createContext({innerWidth:390,performance,setTimeout,clearTimeout,AbortController,Event,document:new EventTarget(),
  location:{origin:'https://appassets.androidplatform.net'},Worker,indexedDB:{},DMLink:{hex:()=>true},
  localStorage:{getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,v)}});
 vm.runInContext(source,ctx);
 local=ctx.HouseOffline({online:()=>true,notify(){},exchange:async request=>{
   sent.push(request.data);
   return {status:'sync',sync:{play,transfer:request.transfer,state:'backed',receipt:sent.length}};
 }});
 try{
   await local.loaded();local.refresh(manifest,true,true,true);local.flush(play);await finished;
   A(local.dm(play));A.match(local.label(play),/synced/);
   A.deepEqual(sent,reset?['part-1','part-1','part-2']:['part-1','part-2']);
   A.deepEqual(applied,reset?[1,2,3]:[1,1,2]);
 }finally{local.suspend();clearTimeout(until)}
}
async function check(){await trial(false);await trial(true)}
module.exports={check};
if(require.main===module)check().then(()=>console.log('PASS #42.4.3 local receipt retry, changed packet, reconnect'));
