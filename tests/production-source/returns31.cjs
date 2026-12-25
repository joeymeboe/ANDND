// Reference from private matrix only. Generated steps apply exclusively to
// fresh isolated test starts, never to a live campaign or its concealed draws.
'use strict';
const a=require('node:assert/strict');
const {build,exercise,tag}=require('./route-matrix.cjs');
const {Area:A,AreaPlay:P}=require('../../campaign/game-runtime.cjs');
function cases(){
 const {area}=require('../../private/campaigns/production-maps/access31.cjs').access();
 const matrix=build();a.equal(tag(matrix),'444b61984d9affe8a8c151891765365ca1641d58255187b747af95e42af84c62');
 const ends=matrix.events.filter(e=>e.on==='finish');a.equal(ends.length,3);
 const ordinary=ends.find(e=>e.at===area.entry&&e.needs.length===2),alt=ends.find(e=>e.at!==area.entry);
 const bonus=matrix.events.find(e=>e.on==='reveal'&&alt.needs.includes(e.fact));
 function prepare(open,finish,checks=[]){
   let s=open;const actions=[];
   const send=x=>{s=P.step(area,s,P.request(area,s,x));actions.push(x)};
   const go=place=>{
     const q=[[s.at[s.actor],[]]],visited=new Set();
     while(q.length){
       const [at,path]=q.shift();
       if(at===place){for(const id of path)send({verb:'go',id});return}
       if(visited.has(at))continue;
       visited.add(at);
       for(const e of matrix.plans[0].steps)if(e.from===at&&!e.needs.length)q.push([e.to,path.concat(e.id)]);
     }
     throw Error('unconnected');
   };
   const act=e=>{
     go(e.at);send({verb:e.on,id:e.id});
     if(e.on==='check'||e.on==='finish')send({verb:'confirm'});
   };
   if(s.revision)send({verb:'switch'});
   for(const e of checks)act(e);
   if(!finish)return {open,actions,end:s};
   for(const f of finish.needs){
     if(s.known[s.actor].includes(f))continue;
     const e=matrix.events.find(v=>v.fact===f);
     if(e.on==='reveal'){
       for(const req of e.needs)if(!s.known[s.actor].includes(req)){
         const test=matrix.events.find(v=>v.fact===req);
         a.equal(test.on,'check');act(test);
         if(!s.known[s.actor].includes(req))return null;
       }
     }
     act(e);
   }
   act(finish);
   a.equal(s.ending,finish.id);
   return {open,actions,end:s};
 }
 const originals=[0,1].map(idx=>{
   let s=exercise(area,matrix,idx,[0,19][idx]).slot.play;
   for(const x of [{verb:'switch'},{verb:'switch'},{verb:'report',fact:s.known[s.actor][0]},{verb:'switch'}])s=P.step(area,s,P.request(area,s,x));
   return s;
 });
 const ledger=originals.map((s,i)=>({...prepare(s,ordinary),slot:i+4}));
 const all=matrix.events.filter(e=>e.on==='check');
 a.equal(all.length,4);a.equal(bonus.needs.length,2);
 const rest=all.filter(e=>!bonus.needs.includes(e.fact));
 for(let seed=0;seed<256;seed++){
   const s=P.create(area,{play:'c3'.repeat(12),seed,rng:2});
   const trial=prepare(s,alt,rest);
   if(trial&&trial.end.rolls.some(r=>!r.success)){ledger.push({...trial,slot:11});break}
 }
 a.equal(ledger.length,3);a.equal(ledger.at(-1).end.rolls.length,4);
 return {area,ledger,ends};
}
module.exports={cases};
if(require.main===module)try{
 const {ledger}=cases();
 for(const t of ledger)console.log('PASS run',t.slot,t.actions.length,'decisions',t.end.rolls.length,'checks',t.end.rolls.filter(r=>!r.success).length,'misses');
}catch(e){console.error('HALT',e.stack.split('\n').map(z=>z.match(/returns31.cjs:(\d+)/)?.[1]).filter(Boolean));process.exitCode=1}
