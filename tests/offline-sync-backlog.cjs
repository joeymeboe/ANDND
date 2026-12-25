'use strict';
// A saved, mixed-survey outbox. Nothing in this test opens a player store.
const A=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const sync=n=>require('../campaign/offline/sync/'+n+'.cjs');
const {encode,decode,slice,digest,hash}=sync('common');
const open=()=>require('../campaign/dm-house43.cjs').open(),dm=open();
const generation=hash('backlog'),id=i=>i.toString(16).padStart(32,'0'),play=id(1);
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'backlog-'));
const host=sync('desktop').open({directory,generation,dm:open()});
let raw=null;
const store={read:()=>raw,write:(p,old,text)=>{A.equal(p,play);A.equal(raw,old);raw=text}};
try{
 const source=sync('engine').bind(dm,generation);
 const {next:base,row}=source.entry(null,{op:'new',play,seed:17,width:390,operation:id(2),
   draft:K.party(K.defaults('fighter'),K.defaults('wizard'))});
 const queue=[],seen=[];
 let local=base;
 function append(d,version,count){
   if(d.surveyVersion>version)return d.withPreviousSurvey(prev=>append(prev,version,count));
   const reader=sync('engine').bind(d,generation);
   for(let i=0;i<count;i++){
     const {stamp,view}=reader.inspect(local),operation=id(3+queue.length);
     const q={op:'choose',play,width:390,operation,stamp,choice:view.actions.find(a=>a.verb==='switch').id};
     const next=reader.entry(local,q);local=next.next;
     queue.push(next.row);seen.push({operation,key:digest(q)});
   }
 }
 for(const [version,count] of [[2,247],[3,61],[4,60],[5,106]])append(dm,version,count);
 const data={play,local,base,queue,offset:0,part:null,seen,reports:[],backups:[],conflict:null,synced:false};
 raw=JSON.stringify({data,seal:digest(data)});
 // Receipt handling must never cold-replay the campaign on the phone.
 const boot=()=>sync('phone').open({store,generation,dm:{...open(),restore(){A.fail('Unneeded replay')}}});
 let phone=boot(),batches=0;
 const initial={op:'sync',...source.scope,play,page:40960,kind:'put',operation:row.q.operation,...slice(encode(row),0)};
 A.equal(host.handle(initial).after,base.digest);
 const first=phone.request(play,true);
 const rows=decode(first.data);rows[1].q.stamp='bad';
 const prefix=host.handle({...first,...slice(encode(rows),0)});
 A.equal(prefix.receipts.length,1);
 // Lose the first reply, then restart partway through the drain.
 const lost=host.handle(first);A.deepEqual(lost.receipts[0],prefix.receipts[0]);
 let n=474;
 while(n){
   const q=phone.request(play,true),r=host.handle(q);
   A(r.state==='batch'||r.state==='ack');
   const count=r.receipts?.length??1;
   A(phone.receive(q,r));batches++;n-=count;
   A.equal(phone.status(play).pending,n);
   if(batches===2)phone=boot();
 }
 const check=phone.request(play,true),result=host.handle(check);
 A.equal(result.state,'current');A.equal(result.digest,local.digest);
 A.equal(phone.receive(check,result),false);
 A.equal(phone.status(play).state,'synced');
 A.equal(phone.branches(play).common.digest,local.digest);
 console.log(JSON.stringify({pending:474,batches,left:n,matched:true,restarted:true,lostReply:true,partialReceipt:true}));
}finally{host.close();fs.rmSync(directory,{recursive:true,force:true})}
