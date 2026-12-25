'use strict';
// Test-only host. Reconstruct each path from the approved reader and the
// movement owner's original order. Return opaque comparisons, never a map.
const assert=require('node:assert/strict');
const fs=require('node:fs'),readline=require('node:readline');
const {load}=require('../../campaign/production-source/intro-next-handoff.cjs');
const {route}=require('./party-decisions31.cjs');
const {tag}=require('./route-matrix.cjs');
const eq=assert.deepEqual;
function bundle(){
 const loader=load(),traces=[];
 const stats={visits:0,named:0,denied:0,aside:0,locations:loader.controls.length,
   noSocket:loader.controls.filter(r=>r.candidates===0).length,assignments:0};
 eq(loader.restrict,{authority:'review-only',permissions:[],assignments:[],physical:false,tactical:false});
 const deny=fn=>{assert.throws(fn);stats.denied++};
 for(const idx of [0,1]){
   const grants=[],steps=[];
   const play=String(idx+6).repeat(24);
   const grant=route(idx,(head,proposal)=>{
     eq(head.play.play,play);
     if(!proposal.receipt){stats.aside++;return}
     const index=stats.visits,action=proposal.action;
     const mode=proposal.receipt.segment.mode==='named'?'review-named':'review-approach';
     const before=tag(head);
     const {proof,next,exception}=loader.visit(index,head,action,mode);
     eq(next.position,proposal.next);
     eq(next.play.revision,head.play.revision+1);
     deny(()=>loader.visit(index,head,action,exception?'review-approach':'review-named'));
     deny(()=>loader.visit(index,next,action,mode));
     deny(()=>loader.visit(index,head,{...action,place:true},mode));
     if(exception){
       for(const bad of ['physical','tactical','sight','placement','zero-cost','production',null]){
         deny(()=>loader.visit(index,head,action,bad));
       }
       stats.named++;
     }
     eq(tag(head),before);
     grants.push(proof);
     steps.push({stamp:tag([proof,before,tag(next)]),actor:next.play.actor,
       named:exception,owned:Object.values(next.play.owners).filter(o=>['hero','ally'].includes(o)).length,
       reports:next.play.history.filter(h=>h.action.verb==='report').length,
       returned:['hero','ally'].every(k=>next.position.party[k].at===null)});
     stats.visits++;
   });
   eq(grant,loader.grants[idx]);
   eq(steps.at(-1).owned,4);eq(steps.at(-1).reports,1);assert(steps.at(-1).returned);
   // Setup handles start with a letter. Pin each to one fixed staged play.
   traces.push({play:'ab'[idx].repeat(24),staged:play,steps,grants,grant});
 }
 eq(stats.visits,82);eq(stats.named,10);eq(stats.aside,10);eq(stats.noSocket,5);
 const basis=tag([loader.basis,traces]);
 const proof={basis,controls:loader.controls,chains:traces.map(t=>t.grants.map(tag)),restrict:loader.restrict};
 function read({play,checkpoint,action}){
   const trace=traces.find(t=>t.play===play);assert(trace);
   let cursor=checkpoint?.cursor??0;
   function snapshot(){
     assert(Number.isInteger(cursor)&&cursor>=0&&cursor<=trace.steps.length);
     const current=trace.steps[cursor-1];
     const key=tag([basis,play,cursor,current?.stamp??'opening']);
     const prefix=trace.steps.slice(0,cursor);
     return {basis,checkpoint:{key,cursor},events:[],view:{play,actor:current?.actor??'hero',cursor,
       pending:false,named:prefix.filter(s=>s.named).length,items:current?.owned??0,reports:current?.reports??0,
       returned:!!current?.returned,complete:cursor===trace.steps.length}};
   }
   const before=snapshot();
   if(checkpoint!==null)eq(checkpoint,before.checkpoint);
   if(action!==null){
     assert(checkpoint);eq(action,{next:cursor+1});cursor++;
   }
   return snapshot();
 }
 return {stats,proof,read};
}
async function run(){
 const {proof,stats,read}=bundle();
 if(process.argv.includes('--host')){
   const lines=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
   for await(const line of lines){
     try{console.log(JSON.stringify(read(JSON.parse(line))))}
     catch{console.log('{"refused":true}')}
   }
   return;
 }
 const fd=Number(process.argv[2]);
 if(Number.isInteger(fd)){
   assert(fd>=3&&fs.fstatSync(fd).isFIFO());
   fs.writeFileSync(fd,JSON.stringify(proof));fs.closeSync(fd);
 }
 console.log('PASS',JSON.stringify(stats));
}
run().catch(e=>{
 const lines=e.stack.split('\n').flatMap(x=>x.match(/intro-next-handoff\.cjs:(\d+):\d+/)?.[1]||[]);
 console.error('STOP '+lines.join(','));process.exitCode=1;
});
