'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),A=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sync-pages-'));
const {open}=require('../campaign/offline/sync/desktop.cjs');
const {open:mobile}=require('../campaign/offline/sync/phone.cjs');
const {open:disk}=require('../campaign/offline/sync/sqlite.cjs');
const {hash,requestSize}=require('../campaign/offline/sync/common.cjs');
const generation=require('../campaign/offline/pack/read.cjs').generation,K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const id=n=>n.toString(16).padStart(32,'0'),play=id(76),dm=require('../campaign/dm-house43.cjs').open();
const options={dm,generation},page=1024,host=path.join(dir,'desktop');
let app,server,store;
function reopen(n=0){
 server?.close();store?.close();
 server=open({...options,directory:host});
 store=disk(path.join(dir,'slot'+n));
 app=mobile({...options,store,page});
}
try{
 reopen();
 const command={op:'new',width:390,play,operation:id(1),draft:K.party(K.defaults('fighter'),K.defaults('wizard'))};
 const cp=app.commit(command);
 const first=app.request(play);A(first.total>page);
 const partial=server.handle(first);
 A.equal(partial.state,'more');
 A.deepEqual(server.handle(first),partial);
 // The shared-world pack extends the original journal generation.
 const get={op:'sync',kind:'get',play,v:2,reader:dm.revision,rules:dm.rules,generation,page,offset:0,transfer:null,have:null};
 A.equal(server.handle(get).state,'incompatible');
 A.equal(server.handle({...get,generation:first.generation}).state,'missing');
 A(app.receive(first,partial));reopen();A.equal(app.request(play).offset,page);
 let tx=1,rx=0,corrupt=true;
 while(app.status(play).pending){
   const q=app.request(play);tx++;
   if(corrupt&&q.offset+q.data.length===q.total){corrupt=false;
     const data=(q.data[0]==='A'?'B':'A')+q.data.slice(1);
     A.throws(()=>server.handle({...q,data}));
     A.throws(()=>server.handle({...q,data,partHash:hash(data)}));
   }
   app.receive(q,server.handle(q));A(tx<20);
 }
 reopen(1);
 for(;;){
   const q=app.request(play);rx++;
   const result=server.handle(q);
   if(rx===1){
     A(result.total>page);
     const data=(result.data[0]==='A'?'B':'A')+result.data.slice(1);
     A.throws(()=>app.receive(q,{...result,data}));A.deepEqual(app.request(play),q);
     A(app.receive(q,result));reopen(1);
     A.equal(app.request(play).offset,page);A(!app.checkpoint(play));continue;
   }
   if(!app.receive(q,result))break;
   A(rx<100);
 }
 A.equal(app.checkpoint(play).digest,cp.digest);
 const pack={op:'content-receipt',set:generation,indexDigest:hash('index')};
 const update={op:'update-receipt',installed:98,installedHash:hash('build')};
 const dmStatus={op:'dm-status',actor:'hero',play,operation:id(5),stamp:hash('stamp'),review:hash('review')};
 const cancel={...dmStatus,op:'dm-cancel'};
 for(const q of [pack,pack,update,dmStatus,cancel])app.report(play,q);
 for(const op of ['dm-review','dm-send','resume','choose','content-read','hello'])A.throws(()=>app.report(play,{...dmStatus,op}));
 A.throws(()=>app.report(play,{...cancel,question:'never queued'}));
 reopen(1);A.deepEqual(app.reports(play),[pack,update,cancel]);
 A(!app.confirmReport(play,pack,{state:'installed',set:generation,indexDigest:hash('wrong')}));
 A(app.confirmReport(play,pack,{state:'installed',set:generation,indexDigest:pack.indexDigest}));
 A(!app.confirmReport(play,update,{status:'current'}));
 A(app.confirmReport(play,update,{state:'installed',code:98,sha256:update.installedHash}));
 A(!app.confirmReport(play,dmStatus,{state:'complete'}));
 A(app.confirmReport(play,cancel,{state:'cancelled'}));A.equal(app.status(play).reports,0);
 const max=requestSize({...first,page:40960,data:'A'.repeat(40960),total:67108864,offset:40960*1500});
 A.throws(()=>requestSize({...first,data:'A'.repeat(65536)}));
 console.log(JSON.stringify({tx,rx,max,generation,reportKinds:3}));
}finally{server?.close();store?.close();fs.rmSync(dir,{recursive:true,force:true})}
