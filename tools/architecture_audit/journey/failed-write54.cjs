'use strict';
// One isolated prior QA party and a synthetic peer. Abort at the primary success event,
// before strict durability can acknowledge the new head, mirror or upgrade pins.
process.env.ANDND_AUDIT_53='1';
const A=require('node:assert/strict'),F=require('./fixture53.cjs'),fs=require('node:fs');
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
let stage='prepare';
function abortOnce(id){
 const put=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(value,key){
   const req=put.call(this,value,key);
   if(this.name==='plays'&&key===id){
     IDBObjectStore.prototype.put=put;
     req.addEventListener('success',()=>{this.transaction.abort();console.log('aborted-primary')});
   }
   return req;
 };
}
(async()=>{
 const kit=await F.prepare(),raw=F.prior(),{play}=JSON.parse(raw).data;
 const peer='6'.repeat(32),other=F.makeSave({play:peer});A.notEqual(play,peer);
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--disable-gpu']});
 try{
   let aborts=0;
   const {page:p,context:c}=await kit.install(browser,{raw,setup:async c=>{
     await c.addInitScript(()=>window.ZeroLink={ready:()=>true,cancel(){},send(){return false}});
     await c.route('**/house-worker.js',r=>r.fulfill({contentType:'text/javascript',body:'('+abortOnce+')('+JSON.stringify(play)+');\n'+kit.worker}),{times:1});
   }});
   p.on('console',m=>{if(m.text()==='aborted-primary')aborts++});
   const journal=(edits=[])=>p.evaluate(({play,peer,edits})=>new Promise((resolve,reject)=>{
     const req=indexedDB.open('andnd.house.saves.2',1);
     req.onsuccess=()=>{
       const db=req.result,tx=db.transaction('plays',edits.length?'readwrite':'readonly'),s=tx.objectStore('plays');
       for(const [key,value] of edits)s.put(value,key);
       const rows=[play,[play,1],[play,2],[play,'before-144'],[play,'before-shared-world-1'],peer,[peer,1]].map(k=>s.get(k));
       tx.oncomplete=()=>{db.close();resolve(rows.map(q=>q.result))};tx.onabort=()=>reject(Error('Storage abort'));
     };
   }),{play,peer,edits});
   const action=commit=>p.evaluate(async({play,commit})=>{
     const run=q=>DMConnect.local.route({...q,play,width:320});
     const v=await run({op:'resume'});
     if(!commit)return [v.revision,v.stamp,v.actor];
     const choice=v.actions.find(a=>a.verb==='follow').id;
     const next=await run({op:'choose',stamp:v.stamp,choice,operation:'2'.repeat(32)});
     return [next.revision,next.stamp,next.actor];
   },{play,commit});
   const reload=async()=>{await p.reload();await p.waitForFunction(()=>DMConnect.local?.ready)};
   stage='abort';
   const before=await journal([[peer,other],[[peer,1],other]]),initial=await action(false);
   await A.rejects(action(true));A.equal(aborts,1);A(await journal().then(x=>JSON.stringify(x)===JSON.stringify(before)));
   stage='retry';await reload();A.deepEqual(await action(false),initial);const current=await action(true);
   A.equal(current[0],initial[0]+1);
   const final=await journal();
   A(final[0]===final[1]&&final[0]!==raw&&final.slice(2,5).every(r=>r===raw)&&final.slice(5).every(r=>r===other));
   const next=JSON.parse(final[0]).data,old=JSON.parse(raw).data;
   A.equal(next.queue.length,old.queue.length+1);
   A(JSON.stringify(next.queue.slice(0,-1))===JSON.stringify(old.queue));
   stage='torn';await journal([[play,'torn']]);await reload();A.deepEqual(await action(false),current);
   stage='split';const split=await journal([[play,raw]]);await reload();await A.rejects(action(false));
   A(JSON.stringify(split)===JSON.stringify(await journal()));
   const proof={id:'failed-write54',observed:'Primary success abort rolled back the entire transaction. Retry after reload appended once with original queue prefix and both upgrade pins. One invalid head resumed from mirror. Two divergent valid heads refused, peer unchanged.',verified:true,
     generation:kit.pack.manifest.generation,worker:hash(kit.worker),original:hash(raw),test:hash(fs.readFileSync(__filename)),aborts,delta:current[0]-initial[0],pending:next.queue.length};
   fs.writeFileSync('private/architecture-audit/5.4/inventory/failed-write.json',JSON.stringify(proof,null,2)+'\n');
   await c.close();console.log('PASS abort, retry, mirror, divergence');
 }finally{await browser.close()}
})().catch(e=>{console.error(stage,e.name,e.stack.split('\n').filter(s=>s.includes(' at ')).slice(0,2));process.exitCode=1});
