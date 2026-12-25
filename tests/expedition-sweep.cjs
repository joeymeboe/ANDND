// Public deterministic sweep. No persisted storage or alternate encounter simulation.
'use strict';
const assert=require('node:assert/strict');
const {fixture}=require('../tools/architecture_audit/code/journey54.cjs');
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const open=()=>require('../campaign/dm-house43.cjs').open();
const dm=open(),cold=open(),limit=process.argv.includes('--smoke')?2:200;
let runs=0;
for(const cls of ['fighter','wizard']){
 const partyBuild=K.party(K.defaults(cls),K.defaults('pugilist'));
 for(let seed=0;seed<limit;seed++){
   const f=fixture({seed,partyBuild},dm);
   f.reach('mine-den-patrol-charge');
   assert(f.state.play.fight||f.state.play.ending);
   const head=dm.head(f.state),restored=cold.restore(JSON.parse(JSON.stringify(f.state)),head);
   assert.deepEqual(restored,f.state);assert.equal(cold.head(restored),head);
   assert.equal(restored.play.sheets.hero.cls,cls);
   assert(!f.offers().some(a=>['go','rest'].includes(a.op)));
   runs++;
 }
}
console.log('Shared encounter admission and independent recovery',runs,'class/seed pairs');
