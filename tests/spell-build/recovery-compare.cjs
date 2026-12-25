'use strict';
// Compare each accepted step with a second trajectory that drops both
// requests and replies. Never use the production save directory.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {open}=require('../../campaign/session-journal40.cjs');
const eq=assert.deepEqual;
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function describe(step,snapshot,view,record){
 const s=snapshot.state;
 return {step,head:snapshot.revision,state:hash(s),history:hash(record),clock:s.clock,
  resources:hash([s.casters,s.spellLedger]),positions:Object.fromEntries(Object.entries(s.units).map(([k,u])=>[k,[u.place,u.position,u.hp,u.type??u.kind]])),
  focus:s.effects.filter(e=>e.concentration).map(e=>[e.caster,e.spell,e.instance,e.target,e.until]),
  form:s.transforms?.ally?.instance??null,pending:s.pendingBlast?[s.pendingBlast.link.caster,s.pendingBlast.link.surface.count,s.pendingBlast.clock]:null,
  rolls:record.events.flatMap(e=>e.rolls),next:hash(view),actions:view.actions?.map(a=>a.verb)??view};
}
// One new directory per trajectory. Neither this path nor the operation
// namespace can point to an existing play.
function compare(out,id,build){
 assert(/^[a-z0-9-]+$/.test(id));
 function run(fault){
  const dir=fs.mkdtempSync(path.join(out,'.trial-'));
  let store,r,draws=[];
  function connect(){
   store?.close();store=open(dir);r=build(store,(sides,i)=>{
    const value=sides===6?2:i===13?20:1;
    draws.push({sides,value});return value;
   });
  }
  try{
   connect();r.start();
   const read=()=>({snapshot:r.snapshot(),view:r.view(),record:store.read(r.play).snapshot.record});
   const states=[],requests=[];
   for(const step of r.steps){
    const before=read(),request=r.request(step,before);
    states.push(describe(step,before.snapshot,before.view,before.record));
    if(fault){connect();eq(read(),before)}
    const reply=r.submit(request),after=read();
    eq(reply,after.view);eq(after.snapshot.revision,before.snapshot.revision+1);
    eq(after.record.events.flatMap(e=>e.rolls),draws);
    if(fault){
     connect();eq(read(),after);
     const offset=draws.length;
     eq(r.submit(request),reply);eq(read(),after);
     assert.throws(()=>r.submit({...request,operation:'f'.repeat(32)}));
     for(const prior of requests)assert.throws(()=>r.submit(prior));
     eq(draws.length,offset);eq(read(),after);
    }
    requests.push(request);
    r.verify(step,before.snapshot.state,after.snapshot.state);
   }
   const final=read();
   states.push(describe('after',final.snapshot,final.view,final.record));
   return {states,final,draws};
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
 }
 const reference=run(false),restored=run(true);
 eq(restored,reference);
 fs.writeFileSync(path.join(out,id+'.json'),JSON.stringify({id,steps:reference.states.length-1,
   differences:[],checkpoints:reference.states.map((row,i)=>({...row,restoredState:restored.states[i].state,
   restoredHistory:restored.states[i].history,restoredNext:restored.states[i].next}))},null,2)+'\n');
 console.log(id,reference.states.length-1,'decisions matched, draws',reference.draws.length);
}
module.exports={compare};
