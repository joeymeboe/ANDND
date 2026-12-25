'use strict';
// Public deterministic test inputs only. No reader substitutes, granted time or writes.
const assert=require('node:assert/strict');
const {fixture}=require('../tools/architecture_audit/code/journey54.cjs');
const W=require('../campaign/production-source/outcome-clock-writers.cjs');
function journal(opts={},dm){
 const f=fixture(opts,dm),rows=[];
 const checkpoint=()=>{
   const state=f.state,head=f.dm.head(state);
   assert.equal(state.play.revision,rows.length);
   rows.push({head,state});return head;
 };
 checkpoint();
 function select(match){
   const a=f.offers().find(match);assert(a,'Required command missing');
   // Record confirmation separately so the projection checks the entire history.
   const before=f.state,head=f.dm.head(before);
   f.act(a);
   if(f.state.play.revision===rows.length+1){
     const state=f.dm.choose(before,{id:a.id,head});
     assert(state.play.pending);rows.push({state,head:f.dm.head(state)});
   }
   checkpoint();return f.state.play.clock;
 }
 const trace=()=>W.shared(rows,rows.at(-1).head);
 const step=()=>select(a=>a.op==='step');
 function short(){
   const initial=f.state.play.clock;
   select(a=>a.op==='rest'&&a.target.kind==='short'&&a.target.id==='begin');
   for(let n=0;f.state.play.restChoices;n++){
     assert(n<3);
     select(a=>a.op==='rest'&&a.target.kind==='short'&&a.target.id!=='begin'&&a.label.includes('Finish'));
   }
   assert.equal(f.state.play.clock,initial+3600);
 }
 return {f,rows,trace,step,select,short};
}
module.exports={journal};
