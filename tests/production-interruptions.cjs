// Real decision adapter, synthetic reply and in-memory storage only.
'use strict';
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V,area,disk}=require('./area-lib.cjs');
const {open}=require('../campaign/dm-decisions.cjs');
const {digest,...body}=A.copy(area);
body.campaign='delayed';
body.clock.schedule=[{id:'bell',at:2,interval:1,until:2,text:'The bell sounds.',cancelOn:null}];
body.facts.push(...['north','south'].map(id=>({id,text:'Road to the '+id,knows:[]})));
const label='Inspect the pier';
body.events.push({on:'draw',id:'road',at:body.entry,label,results:['north','south']});
const stage=A.read(A.pack(body)),newer=A.read(A.pack({...body,revision:2,title:'Updated'}));
const fresh=id=>({area:stage,play:P.create(stage,{play:id.repeat(12),seed:3,rng:2}),draft:'',board:null});
const neighbor=fresh('22');
function prepare(){
 const d=disk(),v=V.open(d);
 v.commit(V.add(V.add(v.data,neighbor),fresh('11')));
 v.send(P.request(stage,v.current.play,{verb:'advance',amount:1}));
 const channel=open({mode:'story',read:()=>V.open(d).current,text:label});
 const {nonce,mode,version,choices}=channel.packet;
 const reply=JSON.stringify({nonce,mode,version,index:choices.find(x=>x.label===label).index});
 const review=channel.review(reply);
 v.send(review.confirm());
 const staged=v.current;
 assert.equal(staged.play.pending.action.verb,'draw');
 const cmd=P.request(stage,staged.play,{verb:'confirm'});
 return {d,staged,cmd,late:()=>channel.review(reply)};
}
async function main(){
 const pristine=prepare(),raw=await V.backup(pristine.staged);
 const baseline=V.open(pristine.d);
 const control=baseline.send(pristine.cmd),expected=baseline.current;
 assert.equal(expected.play.rolls.length,1);
 assert.equal(expected.play.attempts.length,1);
 assert.deepEqual(expected.play.scheduled,[]);
 const tick=P.request(stage,expected.play,{verb:'advance',amount:1});
 baseline.send(tick);
 assert.deepEqual(baseline.current.play.scheduled.map(s=>[s.id,s.at]),[['bell',2]]);
 const cancel=prepare(),v=V.open(cancel.d);
 const cancellation=P.request(stage,v.current.play,{verb:'cancel'});
 v.send(cancellation);
 const prior=cancel.d.rows.slice();
 assert.throws(cancel.late,/unavailable/);
 assert.throws(()=>v.send(cancel.cmd));
 assert.deepEqual(cancel.d.rows,prior);
 assert.deepEqual(v.current.play.rolls,[]);assert.deepEqual(v.current.play.attempts,[]);
 assert.equal(v.current.play.random,cancel.staged.play.random);
 console.log('PASS cancelled suggestion consumed no attempt or roll. Late duplicate suggestion and invalid confirmation refused.');
 const now=Date.now;
 try{
   Date.now=()=>now()+200*86400000;
   const restored=await V.restore(raw,undefined,[newer,stage]);
   assert.deepEqual(restored,pristine.staged);
   const clean=V.open(disk());clean.commit(V.add(clean.data,restored));
   assert.deepEqual(clean.send(pristine.cmd),control);
   assert.deepEqual(clean.current,expected);
   clean.send(tick);assert.deepEqual(clean.current,baseline.current);
   console.log('PASS 200-day format 3 transfer, changed adventure default, original decision intact. No elapsed story time until explicit tick.');
   for(const point of [1,2,3]){
     for(const kind of ['denied','truncated','lost-ack']){
       Date.now=now;
       const {d,cmd,late,staged}=prepare();
       assert.deepEqual(staged,pristine.staged);assert.deepEqual(cmd,pristine.cmd);
       let count=0;
       const interrupted=V.open({...d,write(i,old,text){
         if(++count!==point)return d.write(i,old,text);
         if(kind==='denied')return false;
         d.write(i,old,kind==='truncated'?text.slice(0,-9):text);
         throw Error('Simulated interruption');
       }});
       assert.throws(()=>interrupted.send(cmd),/interruption|commit/);
       assert.equal(count,point);
       Date.now=()=>now()+200*86400000;
       const snapshot=d.rows.slice();
       assert.throws(()=>interrupted.send(cmd),/Reopen/);
       assert.deepEqual(d.rows,snapshot);
       const early=V.open(d);
       const wrote=point-(kind==='lost-ack'?0:1);
       assert.deepEqual(early.current.play,wrote===3?expected.play:staged.play);
       assert.equal(early.recovered,kind==='truncated');
       if(wrote===1||wrote===2){
         assert.deepEqual(early.current.reserved.command,cmd);
         assert.equal(!!early.current.reserved.result,wrote===2);
         assert.throws(()=>early.send(P.request(stage,staged.play,{verb:'cancel'})),/pending draw/);
       }
       if(wrote!==3){
         const failure=V.open({...d,write(){return false}});
         assert.throws(()=>failure.send(cmd),/commit/);
         assert.deepEqual(d.rows,snapshot);
       }
       assert.throws(late,/unavailable/);
       const resume=V.open(d);
       assert.deepEqual(resume.current.reserved?resume.resumeDraw():resume.send(cmd),control);
       assert.deepEqual(resume.current,expected);
       const after=d.rows.slice();
       assert.deepEqual(resume.send(cmd),control);assert.throws(late,/unavailable/);
       assert.throws(()=>resume.send(P.request(stage,staged.play,{verb:'cancel'},'delayed')),/Stale/);
       assert.deepEqual(d.rows,after);
       resume.send(tick);
       const done=V.open(d);assert.deepEqual(done.current,baseline.current);assert.deepEqual(done.data.slots[0],neighbor);
       assert.deepEqual(done.send(tick),baseline.current.play.history.at(-1));
       assert.equal(done.current.play.scheduled.length,1);
     }
     console.log('PASS write',point,'of 3, denied before write, torn body, lost acknowledgement. Fallback held after failed retry, one charge and one result after resume.');
   }
   console.log('PASS all 9 restarts matched baseline at revision',baseline.current.play.revision,'with one scheduled event, unchanged neighbor, stale replies refused. SHA-256',A.hash(A.canonical(baseline.current)));
 }finally{Date.now=now}
}
main().catch(e=>{console.error(e.stack);process.exitCode=1});
