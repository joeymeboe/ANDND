'use strict';
// Only synthetic plays, an in-memory vault and a local interpreter.
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V,disk,area}=require('./area-lib.cjs');
const limit=2*1024*1024,hash=x=>A.hash(A.canonical(x));
const {digest,...body}=A.copy(area);
body.campaign='continuity';
body.clock.schedule=[{id:'gull',at:2,interval:1,until:2,text:'A gull calls.',cancelOn:null}];
for(const id of ['first','second']){
 const results=['north','south'].map(end=>'fact.'+id+'.'+end);
 for(const fact of results)body.facts.push({id:fact,text:'Record '+fact,knows:[]});
 body.events.push({id,on:'draw',at:body.entry,label:'Choose the '+id+' marker',results});
}
const stage=A.read(A.pack(body)),changed=A.read(A.pack({...body,revision:2,title:'Later default'}));
const make=(id='11')=>({area:stage,play:P.create(stage,{play:id.repeat(12),seed:3,rng:2}),board:null,draft:''});
const act=(s,x)=>P.step(stage,s,P.request(stage,s,x));
const start=()=>{
 let s=make().play;
 for(const x of [{verb:'take',id:'item.token'},{verb:'show',id:'event.show'},
   {verb:'consult',text:'I promise Tess to return.'},{verb:'confirm'},{verb:'advance',amount:1}])s=act(s,x);
 assert.deepEqual(s.known,{hero:['fact.signal'],ally:[]});
 assert.equal(s.owners['item.token'],'hero');
 assert.deepEqual(s.memory,[{turn:4,to:'npc.tess',by:'hero',text:'I promise Tess to return.'}]);
 return s;
};
const memory=s=>P.speaker(stage,s,'npc.tess').memories;
const same=(b,expected)=>{
 assert.deepEqual(b,expected);
 assert.deepEqual(memory(b.play),memory(expected.play));
 assert.equal(new Set(b.play.history.map(x=>x.id)).size,b.play.revision);
};
function tally(d){
 const costs=[];
 const write=d.write;
 d.write=(i,old,raw)=>{
   const ok=write(i,old,raw);
   if(ok)costs.push({generation:Buffer.byteLength(raw),pair:d.rows.reduce((n,x)=>n+Buffer.byteLength(x),0)});
   return ok;
 };
 return costs;
}
async function transfer(slot){
 const raw=await V.backup(slot);
 assert.equal(JSON.parse(raw).backup,3);assert(!V.needsPassword(raw));
 await assert.rejects(V.restore(raw,undefined,[changed]),/Missing content/);
 const copy=await V.restore(raw,undefined,[changed,stage]);
 same(copy,slot);
 const d=disk(),costs=tally(d),v=V.open(d);
 v.commit(V.add(v.data,copy));
 const fresh=V.open(d),n=copy.play.revision,history=JSON.parse(d.rows[0]).payload.slots[0].play.history;
 if(n<=3000)assert(Array.isArray(history));
 else{assert.equal(history.format,1);assert.equal(history.rows.length,n)}
 same(fresh.current,slot);
 const bytes=Buffer.byteLength(raw);
 console.log('PASS',n,'receipts, format 3, vault',fresh.bytes,'free',limit-fresh.bytes,'file',bytes,'free',limit-bytes,'state SHA-256',hash(slot));
 return {d,costs,fresh};
}
async function longPlay(){
 assert.equal(A.maxHistory,6000);
 let play=start();
 const send=x=>play=act(play,x);
 function fill(target){
   // Both travelers visit the loft, return and talk to the same witness.
   const go={verb:'go',id:'route.ladder'},talk={verb:'talk',id:'npc.tess'},swap={verb:'switch'};
   while(play.revision+8<=target){
     for(const x of [go,go,talk,swap,go,go,talk,swap]){
       send(x);
       if(x===talk)assert.equal(play.history.at(-1).line.includes('promise Tess'),play.actor==='hero');
     }
   }
   while(play.revision<target)send(swap);
 }
 for(const [id,n] of [['first',3000],['second',A.maxHistory-1]]){
   fill(n-1);
   if(n===A.maxHistory-1){
     const d=disk(),v=V.open(d),near=act(play,{verb:'switch'});
     v.commit(V.add(v.data,{...make(),play:near}));
     const before=d.rows.slice();
     assert.throws(()=>v.send(P.request(stage,near,{verb:'draw',id})),/follow-up/);
     assert.deepEqual(d.rows,before);
     console.log('PASS last history row refused a new two-turn draw before committing its preview.');
   }
   if(n===3000)await transfer({...make(),play});
   send({verb:'draw',id});
   assert.equal(play.pending.action.id,id);
   const {d,costs,fresh}=await transfer({...make(),play});
   const cmd=P.request(stage,play,{verb:'confirm'}),actor=play.actor,witness=memory(play);
   play=P.step(stage,play,cmd);
   const receipt=fresh.send(cmd),reloaded=V.open(d);
   same(reloaded.current,{...make(),play});
   assert.deepEqual(receipt.audience,[actor]);
   assert.deepEqual(memory(reloaded.current.play),witness);
   const roll=reloaded.current.play.rolls.at(-1);
   assert.equal(roll.event,id);assert.equal(roll.id,cmd.id);assert.equal(roll.actor,actor);
   const fact=stage.events.find(e=>e.id===id).results[roll.value-1];
   assert(play.known[actor].includes(fact));
   assert(!play.known[actor==='hero'?'ally':'hero'].includes(fact));
   const original=d.rows.slice();
   assert.deepEqual(reloaded.send(cmd),receipt);
   if(n===A.maxHistory-1)assert.throws(()=>reloaded.send(P.request(stage,play,{verb:'switch'})),/capacity/);
   assert.deepEqual(d.rows,original);assert.equal(costs.length,4);
   const peak=Math.max(...costs.map(x=>x.generation)),pair=Math.max(...costs.map(x=>x.pair));
   console.log('PASS',n,'→',n+1,'draw',roll.value,'for',actor,'only, one private witness. Generation bytes',costs.map(x=>x.generation).join('/'),'peak increase',peak-costs[0].generation,'pair peak',pair,'next state SHA-256',hash(reloaded.current));
   await transfer({...make(),play});
 }
 console.log('PASS 6,001 refused, duplicate confirmations made no writes. No missing or repeated event IDs.');
}
async function dense(){
 // A second-generation save has a 64-byte previous checksum. Measure a real
 // history and tune only the draft to land one byte either side of the cap.
 const initial=make('22'),base=V.add(V.empty(),initial);
 let play=initial.play;
 const predicted=slot=>Buffer.byteLength(JSON.stringify({version:1,generation:2,previous:'0'.repeat(64),
   payload:V.update(base,slot),checksum:'0'.repeat(64)}));
 const left=()=>limit-predicted({...initial,play});
 const large={verb:'consult',text:'木'.repeat(300)};
 for(let i=0;i<870;i++)play=act(play,large);
 while(left()>2500)play=act(play,large);
 while(left()>1000)play=act(play,{verb:'switch'});
 const room=left();assert(room>1&&room<=1077);
 for(const delta of [-1,0,1]){
   const d=disk(),v=V.open(d);
   v.commit(base);const before=d.rows.slice(),pad=room+delta;
   const slot={...initial,play,draft:'木'.repeat(Math.floor(pad/3))+'x'.repeat(pad%3)};
   assert.equal(predicted(slot),limit+delta);
   if(delta>0){
     v.commit(V.update(v.data,slot));
     assert(v.bytes<limit);assert.equal(d.rows[0],before[0]);
     assert.equal(JSON.parse(d.rows[1]).payload.slots[0].play.history.format,1);
     same(V.open(d).current,slot);
     console.log('PASS',limit+delta,'expanded bytes packed to',v.bytes,'before writing. Previous generation intact.');
   }else{
     v.commit(V.update(v.data,slot));
     assert.equal(v.bytes,limit+delta);same(V.open(d).current,slot);
     const raw=await V.backup(slot);
     assert.equal(JSON.parse(raw).encoding,'gzip');
     same(await V.restore(raw,undefined,[stage]),slot);
     console.log('PASS',v.bytes,'vault bytes at',play.revision,'dense UTF-8 decisions, gzip format 3 bytes',Buffer.byteLength(raw),'replayed exactly.');
   }
 }
}
async function crossing(){
 // Size the same history with and without compact rows. The expanded form
 // here is a counterfactual, never a proposed write to a legacy reader.
 const expanded=play=>Buffer.byteLength(JSON.stringify({version:1,generation:1,previous:'',
   payload:V.add(V.empty(),{...make(),play}),checksum:'0'.repeat(64)}));
 let play=start();
 while(play.revision<4200)play=act(play,{verb:'switch'});
 const pending=()=>act(play,{verb:'draw',id:'first'});
 while(limit-expanded(pending())>2500)play=act(play,{verb:'consult',text:'木'.repeat(300)});
 while(limit-expanded(pending())>270)play=act(play,{verb:'switch'});
 const staged=pending(),cmd=P.request(stage,staged,{verb:'confirm'}),next=P.step(stage,staged,cmd);
 const before=expanded(staged),after=expanded(next);
 assert(before<limit&&after>limit);
 const {d,fresh}=await transfer({...make(),play:staged});
 const original=fresh.bytes,witness=memory(staged);
 fresh.send(cmd);
 const reopened=V.open(d);
 same(reopened.current,{...make(),play:next});
 assert.deepEqual(memory(reopened.current.play),witness);
 assert.deepEqual(reopened.current.play.rolls,next.rolls);
 assert.equal(next.rolls.length,1);
 await transfer(reopened.current);
 console.log('PASS projected expanded bytes',before,'→',after,'across 2 MiB. Measured compact generation',original,'→',reopened.bytes,'one identical draw and private witness.');
}
(async()=>{await longPlay();await dense();await crossing()})().catch(e=>{console.error(e.stack);process.exitCode=1});
