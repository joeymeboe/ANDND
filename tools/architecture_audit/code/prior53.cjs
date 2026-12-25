'use strict';
// Only two specifically approved archived disposable QA histories.
// Never emit a character, decision, save, outcome, source text or identifier.
const {seed}=require('../../../tests/world75-house-fixture.cjs');
const {bind}=require('../../../campaign/offline/sync/engine.cjs');
const {generation}=require('../../../campaign/offline/pack/read.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
let stage='open',passed=0;
try{
 const dm=require('../../../campaign/dm-house43.cjs').open(),engine=bind(dm,generation);
 dm.withPriorContent(old=>{
  const legacy=bind(old,generation);
  for(const key of ['A','B']){
   stage='seed';
   let {cp}=seed(old,legacy,null,key);
   stage='inspect';
   const prior=cp.snapshot.state.play;
   const n=prior.revision;
   const slots=Object.keys(prior.members).filter(id=>prior.members[id].status==='alive');
   function act(match){
    const {view,stamp,state}=engine.inspect(cp);
    const choice=dm.scene(state).actions.find(match);
    assert(choice&&view.actions.some(q=>q.id===choice.id));
    cp=engine.entry(cp,{op:'choose',play:cp.play,operation:(cp.revision+1).toString(16).padStart(32,'c'),choice:choice.id,width:390,stamp,routine:0}).next;
   }
   stage='continue';act(a=>a.op==='continue');stage='confirm';act(a=>a.op==='confirm');
   const moved=cp.snapshot.state.play;
   stage='verify';assert.equal(moved.revision,n+2);assert(moved.journey&&moved.journey.outcome===prior.ending&&!moved.ending);
   assert.deepEqual(moved.awards,prior.awards);assert.deepEqual(moved.sheets,prior.sheets);
   assert(slots.every(id=>moved.members[id].ambient&&moved.members[id].position));
   assert.equal(new Set(slots.map(id=>String(moved.members[id].position))).size,slots.length);
   stage='cold';assert.deepEqual(dm.restore(JSON.parse(JSON.stringify(cp.snapshot.state)),cp.snapshot.head),cp.snapshot.state);
   stage='reverse';act(a=>a.op==='go'&&dm.linkAnchor(a.target)==='e7');act(a=>a.op==='confirm');
   assert(!cp.snapshot.state.play.members[cp.snapshot.state.play.actor].ambient);
   stage='repeat';act(a=>a.op==='go'&&a.destination==='street');act(a=>a.op==='confirm');
   assert(cp.snapshot.state.play.members[cp.snapshot.state.play.actor].ambient);
   assert.deepEqual(cp.snapshot.state.play.awards,prior.awards);
   assert.equal(cp.snapshot.state.play.journey.outcome,prior.ending);
   passed++;
  }
 });
 fs.writeFileSync('private/architecture-audit/5.3/code/resolved.json',JSON.stringify({verified:passed,readOnly:true,confirmed:true,exactSheets:true,pendingAwardsRetained:true,coldRestore:true,reverse:true,repeat:true}));
 console.log('Verified prior paths',passed);
}catch(e){console.error('QA check stopped at',stage,'after',passed,'source frames',String(e.stack).split('\n').filter(s=>s.trim().startsWith('at ')).slice(0,5).map(s=>s.match(/[a-zA-Z0-9.-]+\.cjs:\d+/)?.[0]||'native'));process.exitCode=1}
