'use strict';
// Only the disposable campaign walk runs here. No phone or real save.
const assert=require('node:assert/strict');
const awards=require('../campaign/dm-house-awards43.cjs');
const rules=require('../game/optional-rules.js');
const H=require('../campaign/dm-house43.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const {sources}=require('../campaign/dm-house-sources43.cjs');
const floors=awards.thresholds(sources().rules);
assert([2,3,5].every(n=>Object.values(floors).includes(n)));
assert(!rules.defaults().values.houseLevels);
assert(rules.normalize({v:1,values:{houseLevels:true}}).values.houseLevels);
const open=H.open;
H.open=()=>{
 const d=open();
 const K=C.house43.creator;
 const start=q=>d.start({...q,partyBuild:K.party(K.defaults("fighter"),K.defaults("wizard"))});
 return {...d,start,choose:(s,q)=>{
   if(q.advance)q.advance.picks=C.house43.level(s.play.sheets[s.play.actor],q.advance.level).picks;
   return d.choose(s,{...q,houseLevels:1});
 }};
};
let walk;
try{walk=require('../private/campaigns/production-source/house/earned43.cjs').earn()}
finally{H.open=open}
const play=()=>walk.s().play;
for(const m of Object.values(play().awards.members))assert.deepEqual(m.queue.map(x=>x.level),[2,3]);
walk.advance();walk.advance();walk.choose('switch');walk.advance();walk.advance();
const snapshot=walk.snapshot(),cold=open();
assert.equal(cold.head(cold.restore(snapshot.state,snapshot.head)),snapshot.head);
assert.equal(walk.journal().ledger.actors.hero.level,3);
const s=structuredClone(play()),actors=['hero','ally'];
const event=slot=>[{cause:'resolved.'+slot}];
const victory=slot=>awards.accelerate({...s,fight:{slot}},s,event(slot),floors);
assert(!awards.accelerate({...s,fight:{slot:'test'}},s,[],floors));
assert(victory('test'));
s.cleared.test=true;
assert(!victory('test'));
s.members.ally.visited.push(Object.keys(floors).find(k=>floors[k]===5));
assert(awards.accelerate(s,s,[],floors));
assert(!victory('cap'));
for(const k of actors){
 const m=s.awards.members[k];
 for(const level of [4,5]){
   const actor=s.sheets[k],{picks}=C.house43.level(actor,level),step={level,picks};
   C.house43.checkAdvance(actor,step);
   s.sheets[k]=C.growth.apply(actor,step,m);
   awards.accept(s.awards,k,step);
 }
 assert.equal(s.sheets[k].level,5);
 assert.equal(m.queue.length,0);
}
console.log('House leveling OK · two seats, victory, story overlap, cold restore, cap and 4–5 choices');
