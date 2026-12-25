'use strict';
// Play the authored campaign with a player-built pair. No old field reducer
// or direct assignment of combat state, attributes, hit points or rewards.
const assert=require('node:assert/strict'),{finish}=require('../tools/architecture_audit/code/route54.cjs');
const seen=new Set();
const f=finish(7,(id,session)=>{
 const s=session.state.play;
 if(s.fight){
   seen.add(id);
   assert(s.fight.hp.some(n=>n>0));
   assert(s.fight.hp.every(n=>n>=0));
   const bad=JSON.parse(JSON.stringify(session.state));
   bad.play.fight.hp[0]++;
   assert.throws(()=>session.dm.restore(bad,session.dm.head(session.state)));
 }
});
assert(seen.has('guards')&&seen.has('mage'));
assert(f.state.play.ending);
assert(!f.state.play.fight);
const head=f.dm.head(f.state);
f.resume();assert.equal(f.dm.head(f.state),head);
console.log('Expedition · authored battles, forged HP, completion and restore verified',f.commands.length);
