'use strict';
// Consume a pinned private comparison on a local pipe. Return only counts.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {Area:A,AreaPlay:P,AreaStore:V}=require('../../campaign/game-runtime.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
const tag=x=>digest(A.canonical(x)),eq=assert.deepEqual;
async function run(){
 const input=JSON.parse(fs.readFileSync(0,'utf8'));
 const a=A.read(JSON.stringify(input.area)),other=A.read(JSON.stringify(input.intro));
 const hold=input.blocked;
 const walk=input.edges;
 const stats={plays:0,actions:0,foreign:0,denied:0,retained:0,opens:0,edges:0,returns:0,
   signals:0,records:0,visits:0,blocked:0,stale:0,pending:0,grants:0};
 eq(a.campaign,other.campaign);assert.notEqual(a.digest,other.digest);assert.notEqual(a.area,other.area);
 eq(a.routes.length,5);eq(a.items.length,1);eq(a.people.length,1);eq(a.events.length,6);
 const places=new Set(a.places.map(r=>r.id));
 eq(walk.length,10);
 const origin=a.entry;
 const trips=walk.filter(e=>e.from===origin);eq(trips.length,5);
 const role=k=>k==='ally'?'hero':'ally';
 const overlapping=other.places.filter(q=>places.has(q.id));
 eq(overlapping.length,1);eq(overlapping[0].id,origin);
 const seen=new Set(),visits=new Set();
 const declines=(s,x)=>{
   const before=tag(s);
   assert.throws(()=>P.step(a,s,P.request(a,s,x)));
   eq(tag(s),before);stats.denied++;
 };
 for(const lead of ['hero','ally']){
   const away=role(lead);
   for(const share of [false,true]){
     const identity={play:'f'.repeat(24),seed:lead==='ally'?31:32,rng:2};
     let s=P.create(a,identity),t=P.create(other,identity);
     const slot=()=>({area:a,play:s,board:null,draft:''});
     async function reopen(){
       const before=slot();
       V.inspect(before,true);
       const saved=await V.backup(before);
       await assert.rejects(V.restore(saved,undefined,[other]));stats.foreign++;
       const restored=await V.restore(saved,undefined,[other,a]);
       eq(restored,before);eq(P.options(a,s),P.options(a,restored.play));
       s=restored.play;stats.opens++;
     }
     const step=(verb,id,more={})=>{
       const x={verb,...(id?{id}:{}),...more};
       if(!['switch','report'].includes(verb))assert(P.options(a,s).some(u=>u.verb===verb&&u.id===id));
       const req=P.request(a,s,x);
       const before=tag(s),next=P.step(a,s,req);
       eq(P.step(a,next,req),next);
       assert.throws(()=>P.step(a,next,{...req,id:'stale'}));
       eq(tag(s),before);eq(s.random,next.random);eq(s.tick,next.tick);
       s=next;stats.actions++;stats.stale++;
     };
     if(lead==='ally'){
       step('switch');
       t=P.step(other,t,P.request(other,t,{verb:'switch'}));
     }
     // Same campaign, local spelling, acting traveler, play and revision.
     // A valid command from either area must fail in its namesake.
     const same=other.places.find(q=>q.id===origin);
     assert(same);eq(s.actor,t.actor);eq(s.revision,t.revision);eq(s.play,t.play);
     const foreign=P.options(other,t).find(r=>r.verb==='go');
     const local=P.options(a,s).find(r=>r.verb==='go');
     for(const [board,state,otherBoard,foreignState,x] of [[a,s,other,t,foreign],[other,t,a,s,local]]){
       const req=P.request(otherBoard,foreignState,{verb:'go',id:x.id});
       const prior=tag(state);
       assert.throws(()=>P.step(board,state,req));
       const valid=P.options(board,state).find(r=>r.verb==='go');
       assert.throws(()=>P.step(board,state,{...req,id:valid.id}));
       assert.throws(()=>V.inspect({area:board,play:foreignState,board:null,draft:''},true));
       eq(tag(state),prior);stats.foreign+=3;
     }
     const book=new Set(),earned=new Set();
     for(const e of share?[...trips].reverse():trips){
       assert(!book.has(e.key));book.add(e.key);
       const back=walk.find(q=>q.key===e.key&&q.from===e.to&&q.to===origin);
       assert(back);eq(s.actor,lead);
       step('go',e.key);eq(s.at[lead],e.to);eq(s.at[away],origin);
       seen.add(tag([e.key,e.from,e.to]));visits.add(e.to);stats.visits++;stats.edges++;
       if(e.to===hold.fromRoom){
         assert(!P.options(a,s).some(x=>x.id===hold.key));
         declines(s,{verb:'go',id:hold.key});stats.blocked++;
       }
       const here=a.events.filter(r=>r.at===e.to||r.on==='talk'&&a.people.find(p=>p.id===r.person)?.at===e.to);
       for(const x of here){
         if(x.on==='talk'){
           if(!s.known[lead].includes(x.fact))step('talk',x.person);
         }else{
           eq(x.on,'inspect');step(x.on,x.id);
           declines(s,{verb:'inspect',id:x.id});
         }
         assert(s.known[lead].includes(x.fact)&&!s.known[away].includes(x.fact));
         earned.add(x.fact);stats.records++;
       }
       if(here.length)declines(s,{verb:'report',fact:here[0].fact});
       const item=a.items[0];
       if(item.at===e.to){
         step('take',item.id);eq(s.owners[item.id],lead);
         declines(s,{verb:'take',id:item.id});declines(s,{verb:'give',id:item.id});
       }
       await reopen();
       step('go',back.key);seen.add(tag([back.key,back.from,back.to]));stats.edges++;stats.returns++;
       eq(s.at[lead],origin);eq(s.at[away],origin);
       eq([...s.known[lead]].sort(),[...earned].sort());eq(s.known[away],[]);
     }
     eq(earned.size,6);eq(book.size,5);
     const item=a.items[0];eq(s.owners[item.id],lead);
     const beforeGive=s;
     step('give',item.id);assert(s.pending);await reopen();stats.pending++;
     step('cancel');eq(s.owners,beforeGive.owners);eq(s.known,beforeGive.known);
     step('give',item.id);await reopen();stats.pending++;step('confirm');eq(s.owners[item.id],away);
     declines(s,{verb:'give',id:item.id});
     const privateFact=a.events.find(e=>e.on==='talk').fact;
     if(share){
       step('report',undefined,{fact:privateFact});
       declines(s,{verb:'report',fact:privateFact});stats.signals++;
     }
     step('switch');eq(s.actor,away);eq(s.known[away],share?[privateFact]:[]);
     await reopen();
     const destination=trips.find(e=>e.to===item.at);
     step('go',destination.key);
     eq(s.owners[item.id],away);declines(s,{verb:'take',id:item.id});
     step('go',destination.key);
     await reopen();
     eq(s.at[away],origin);eq(s.at[lead],origin);eq(s.owners[item.id],away);
     eq(s.known[away],share?[privateFact]:[]);eq(s.known[lead].length,6);
     eq(s.history.filter(h=>h.action.verb==='give').length,2);
     eq(s.history.filter(h=>h.action.verb==='report').length,Number(share));
     eq(s.rolls,[]);eq(s.tick,0);assert(!s.ending&&!s.encounter);
     stats.edges+=2;stats.returns++;stats.retained++;stats.plays++;
   }
 }
 eq(seen.size,10);eq(visits.size,5);eq(stats.records,24);
 // If the blocked endpoint is the hub, test the corresponding refusal
 // at that legitimate start in addition to the leaf checks.
 if(hold.fromRoom===origin){
   const s=P.create(a,{play:'e'.repeat(24),seed:1,rng:2});
   declines(s,{verb:'go',id:hold.key});stats.blocked++;
 }
 assert(stats.blocked>0);
 console.log(JSON.stringify(stats));
}
run().catch(e=>{
 const lines=e.stack.split('\n').flatMap(s=>s.match(/seam-review\.cjs:(\d+):\d+/)?.[1]||[]);
 console.error('STOP',lines.join(','));process.exitCode=1;
});
