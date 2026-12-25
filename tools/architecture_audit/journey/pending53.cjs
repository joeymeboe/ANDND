'use strict';
// Frozen pre-expansion synthetic party, active reader and verified historic edge.
const assert=require('node:assert/strict');
const prior=JSON.parse(require('./fixture53.cjs').prior()).data;
const dm=require('../../../campaign/dm-house43.cjs').open();
const {bind}=require('../../../campaign/offline/sync/engine.cjs');
const {generation}=require('../../../campaign/offline/pack/read.cjs');
const active=bind(dm,generation);
dm.withPriorContent(old=>{
 const legacy=bind(old,generation);
 let cp=prior.local,edge=0;
 const submit=find=>{
  const {state,stamp}=legacy.inspect(cp);
  const a=old.scene(state).actions.find(find);assert(a);
  const q={op:'choose',play:cp.play,width:390,operation:(cp.revision+2).toString(16).padStart(32,'0'),stamp,choice:a.id};
  const expected=legacy.entry(cp,q);
  const row=active.entry(cp,q,expected.next.digest);
  assert.equal(row.next.digest,expected.next.digest);
  const current=active.entry(cp,q);
  if(current.next.digest!==row.next.digest){
   edge++;assert(!cp.snapshot.state.play.journey);
   assert(current.next.snapshot.state.play.journey);
   assert(current.next.snapshot.state.play.history.at(-1).worldRevision);
   assert(!row.next.snapshot.state.play.history.at(-1).worldRevision);
   assert.equal(active.inspect(current.next).view.head,current.next.snapshot.head);
   assert.throws(()=>active.entry(cp,{...q,worldRevision:'bad'}));
  }
  cp=expected.next;
  assert.equal(active.inspect(cp).view.head,cp.snapshot.head);
 };
 function act(find){submit(find);if(cp.snapshot.state.play.pending)submit(a=>a.op==='confirm')}
 act(a=>a.op==='follow');act(a=>a.op==='go');act(a=>a.destination==='street');
 assert.equal(edge,1);
 console.log('Pending commands verified',cp.revision,edge);
});
