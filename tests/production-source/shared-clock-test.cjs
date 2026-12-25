'use strict';
// Only canonical public session checkpoints. No permission to read a campaign.
const assert=require('node:assert/strict');
const {journal}=require('../shared-session-fixture.cjs');
const W=require('../../campaign/production-source/outcome-clock-writers.cjs');
function exercise(){
 const j=journal(),origin=j.trace(),start=j.rows[0],states=[];
 for(const offset of [-1,0,1]){
   const t=j.step();assert.equal(t,offset+2);
   const now=j.trace();states.push(now);
   assert.equal(W.position(origin,now,'second',2),offset);
   assert.equal(W.position(origin,now,'month'),null);
   assert.equal(W.position(origin,now,'round',1),null);
   assert.deepEqual(now.permissions,[]);assert(Object.isFrozen(now));
   assert.deepEqual(now,j.trace());
   assert.throws(()=>W.position(now,origin,'second',2));
   assert.throws(()=>W.position(origin,{...now},'second',2));
 }
 const end=states.at(-1),head=end.head;
 assert.equal(W.elapsed(states[0],end).second,2);
 assert.throws(()=>W.position(origin,end,'second',0));
 assert.throws(()=>W.position(origin,end,'invalid',2));
 assert.throws(()=>W.shared(j.rows,start.head));
 assert.throws(()=>W.shared(j.rows.slice(1),head));
 assert.throws(()=>W.shared([...j.rows,j.rows.at(-1)],head));
 for(const change of [x=>x[1].state.play.clock++,x=>x[2].state.play.history.reverse(),
  x=>x[1].head='other',x=>x.reverse(),x=>x[1].state.play.actor='ally',
  x=>x[1].time=1,x=>x.splice(1,1),x=>x[2].state.play.campaign='house']){
   const rows=structuredClone(j.rows);change(rows);assert.throws(()=>W.shared(rows,head));
 }
 const other=journal({play:'c'.repeat(32)},j.f.dm);other.step();
 assert.throws(()=>W.elapsed(origin,other.trace()));
 assert.throws(()=>W.shared([start,other.rows[1]],other.rows[1].head));
 const branch=journal({},j.f.dm);branch.select(a=>a.op==='switch');
 assert.throws(()=>W.elapsed(branch.trace(),end));
 assert.throws(()=>W.shared([start,branch.rows[1],...j.rows.slice(2)],head));
 assert.throws(()=>W.monitor({},null,null,origin));
 assert.throws(()=>W.comparisons({base:'{}',extension:'{}',comparison:'{}'},{revision:'stale',rows:[]}));
 return {seconds:states.map(v=>v.time),permissions:0,liveCalls:0};
}
module.exports={exercise};
