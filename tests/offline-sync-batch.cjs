'use strict';
// Disposable reader-41 peers exercise the same request/receipt API as the worker.
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const Wire=require('../campaign/offline/sync/common.cjs'),Phone=require('../campaign/offline/sync/phone.cjs');
const Desktop=require('../campaign/offline/sync/desktop.cjs'),Store=require('../campaign/offline/sync/sqlite.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const dm=require('../campaign/dm-house43.cjs').open(),generation=Wire.hash('batch fixture');
const engine=require('../campaign/offline/sync/engine.cjs').bind(dm,generation);
const root=fs.mkdtempSync(path.join(os.tmpdir(),'offline-batch-'));
const id=n=>n.toString(16).padStart(32,'0'),draft=K.party(K.defaults('fighter'),K.defaults('wizard'));
const play=id(1),fork=id(2),wide=id(3);
let host,phone,store,otherStore,n=100,largest=0;
function boot(page=40960){
 host?.close();store?.close();
 host=Desktop.open({directory:path.join(root,'desktop'),generation,dm});
 store=Store.open(path.join(root,'phone'));phone=Phone.open({dm,generation,store,page});
}
function send(q){
 largest=Math.max(largest,Wire.requestSize(q));
 return host.handle(JSON.parse(JSON.stringify(q)));
}
const start=play=>phone.commit({play,op:'new',width:390,operation:id(n++),seed:12,draft});
function action(play,rules=false){
 const cp=phone.checkpoint(play),{view,stamp}=engine.inspect(cp);
 return phone.commit({play,operation:id(n++),stamp,width:390,...(rules?
   {op:'rules',revision:cp.prefs.revision,values:{fastRun:true}}:
   {op:'choose',choice:view.actions.find(a=>a.verb==='switch').id})});
}
function current(play){
 const q=phone.request(play,true);
 A.equal(q.kind,'get');A.equal(send(q).state,'current');
 A.equal(phone.status(play).state,'synced');
}
try{
 boot();start(play);action(play,true);action(play);
 const single=phone.request(play),first=phone.request(play,true);
 A.equal(single.kind,'put');A.equal(first.kind,'batch');A.equal(first.count,3);
 const recode=fn=>{const rows=Wire.decode(first.data);fn(rows);return {...first,...Wire.slice(Wire.encode(rows),0)}};
 for(const bad of [{...first,transfer:generation},{...first,count:17},{...first,offset:first.page},
   recode(r=>r[1].q.play=fork),recode(r=>r[2].base=generation),recode(r=>r[2].q.operation=r[0].q.operation)]){
   A.throws(()=>send(bad));
 }
 A.equal(send({op:'sync',...engine.scope,play,kind:'get',page:first.page,offset:0,transfer:null,have:null}).state,'missing');
 // A stray legacy put and a dropped full response must both replay as receipts.
 const one=send(single);boot();
 const lost=send(first);A.deepEqual(lost.receipts[0],one);boot();
 const replay=send(phone.request(play,true));A.deepEqual(replay,lost);
 const extra=action(play),before=store.read(play);
 for(const bad of [{...replay,transfer:generation},{...replay,receipts:[]},
    {...replay,receipts:[...replay.receipts].reverse()},
    {...replay,receipts:[...replay.receipts,{...replay.receipts[0]}]}]){
   A.throws(()=>phone.receive(first,bad));A.equal(store.read(play),before);
 }
 A(phone.receive(first,replay));A.equal(phone.status(play).pending,1);
 A.equal(phone.branches(play).common.digest,replay.receipts[2].after);
 A.equal(phone.checkpoint(play).digest,extra.digest);
 A(phone.receive(first,lost));A.equal(phone.status(play).pending,1);
 for(let i=0;i<18;i++)action(play);
 const counts=[];
 while(phone.status(play).pending){
   const q=phone.request(play,true),reply=send(q);
   A.equal(q.kind,'batch');A(q.count<=16);A.equal(reply.receipts.length,q.count);
   A(phone.receive(q,reply));counts.push(q.count);
 }
 A.deepEqual(counts,[16,3]);current(play);
 // A desktop edit after a partially committed prefix must preserve both saves.
 const common=start(fork);action(fork);const mine=action(fork);
 const pending=phone.request(fork,true);send(phone.request(fork));
 otherStore=Store.open(path.join(root,'other'));
 const other=Phone.open({dm,generation,store:otherStore});
 const get=other.request(fork);A.equal(other.receive(get,send(get)),false);
 const theirs=other.commit({play:fork,operation:id(n++),stamp:engine.inspect(common).stamp,width:390,
   op:'rules',revision:0,values:{fastRun:true}});
 const edit=other.request(fork);other.receive(edit,send(edit));
 const prefix=send(pending);A.equal(prefix.receipts.length,1);
 A(phone.receive(pending,prefix));boot();
 A.equal(phone.status(fork).pending,2);
 const remaining=phone.request(fork,true);A.equal(phone.receive(remaining,send(remaining)),false);
 A.equal(phone.status(fork).state,'conflict');
 const branches=phone.branches(fork);
 A.equal(branches.local.digest,mine.digest);A.equal(branches.common.digest,common.digest);
 A.equal(branches.remote.digest,theirs.digest);
 // A large first operation must retain v2 paged upload through a restart.
 boot(1024);start(wide);action(wide);
 let pages=0;
 while(phone.status(wide).pending){
   const q=phone.request(wide,true);A.equal(q.kind,'put');A(q.data.length<=1024);
   A(phone.receive(q,send(q)));if(++pages===1)boot(1024);A(pages<40);
 }
 A(pages>2);current(wide);
 console.log(JSON.stringify({ordered:counts,largestRequest:largest,legacyPages:pages,lostReply:true,
   delayedAppend:true,invalidRequests:6,invalidReceipts:4,conflictPrefix:prefix.receipts.length}));
}finally{host?.close();store?.close();otherStore?.close();fs.rmSync(root,{recursive:true,force:true})}
