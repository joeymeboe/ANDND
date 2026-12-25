'use strict';
// Explicit visual and source decisions are separate from the worker queue.
// A sealed manifest may only publish against the exact same live catalog.
const assert=require('node:assert/strict'),path=require('node:path');
const Q=require('./house.cjs'),C=require('../release/catalog.cjs'),M=require('../release/manage.cjs');
const P=require('../review/reconcile/proof.cjs'),{commit}=require('../manager/transaction.cjs');
const {isolate}=require('../release/rehearse.cjs');
function prepare(q,decisions){
 const {host,current,roster,target}=q,records={},approvals={},receipts={};
 const expected=current.head;
 for(const [key,reason] of Object.entries(decisions)){
   const r=q.rows.find(row=>row.key===key);
   assert(r?.status==='review'&&reason.trim().length>10,key+' requires a reviewed visit');
   const {visit:v,visual:w,digest,id,record}=r,m=v.metrics;
   assert(v.ok&&v.digest===digest&&m.digest===digest&&v.id===id&&v.host===host&&w.host===host);
   assert(m.restoreVerified&&m.returnVerified&&m.reentryVerified&&m.placements===record.scene.placements.length);
   assert(m.pieces||!m.placements,key+' has no visible pieces');
   assert(/^render-[A-Za-z0-9]{6}$/.test(v.capture));
   const dir=path.join(P.base,v.capture);
   assert.deepEqual(v.frame,P.frames(dir));assert.deepEqual(w.frame,v.frame);
   assert.deepEqual(w.images,P.images(dir,w.images.script));
   assert.equal(current.rooms[id],r.supersedes);
   if(r.supersedes)assert(!Object.hasOwn(roster.prior,id));
   records[id]=record;approvals[id]=digest;
   receipts[id]={id,digest,decision:'approve',reviewer:'coordinator',key,task:r.task,resolutions:reason,
     stage:target,host,expected,source:roster.source,assessment:roster.assessment,notes:r.notes,
     visit:C.hash(v),images:C.hash(w),capture:v.capture,supersedes:r.supersedes};
 }
 assert(Object.keys(records).length);
 return {receipts,batch:{expected,records,approvals}};
}
function deliver(name,decisions){
 assert(/^[a-z0-9-]+$/.test(name)&&!Q.get('pushed',name+'.json'));
 const q=Q.load(Object.keys(decisions)),{batch,receipts}=prepare(q,decisions);
 assert.equal(q.target,M.liveName(),'Cannot commit an inactive host');
 const head=isolate(q.stage,(copy,store)=>{
   const next=C.publish(store,batch.records,batch.approvals,batch.expected);
   const lookup=C.lookup(store);
   for(const [id,d] of Object.entries({...q.current.rooms,...batch.approvals}))assert.equal(C.hash(lookup(id)),d);
   return next.head;
 });
 const sealed={name,expected:batch.expected,stage:q.target,head,receipts};
 Q.save(sealed,'decisions',name+'.json');
 assert.deepEqual(prepare(Q.load(Object.keys(decisions)),decisions).receipts,receipts);
 const result=commit(batch,head,[C.home,M.catalog(q.original)]);
 for(const r of Object.values(receipts))Q.save({...r,head},'../generated',r.digest+'.json');
 const total=Object.keys(C.current().rooms).length;
 Q.save({...sealed,...result,total,epoch:Date.now()},'pushed',name+'.json');
 console.log(name,result,total);
}
if(require.main===module){
 process.umask(0o077);
 deliver(process.argv[2],JSON.parse(require('node:fs').readFileSync(0,'utf8')));
}
module.exports={prepare,deliver};
