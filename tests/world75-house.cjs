'use strict';
const assert=require('node:assert/strict');
const {seed,branch,departure}=require('./world75-house-fixture.cjs');
const dm=require('../campaign/dm-house43.cjs').open();
const generation=require('../campaign/offline/pack/read.cjs').generation;
const engine=require('../campaign/offline/sync/engine.cjs').bind(dm,generation);
function check(cp){
 const before=JSON.stringify(cp),{state,stamp}=engine.inspect(cp),s=state.play;
 const out=departure(dm,engine,cp,stamp);
 assert(out&&out.version===1&&out.digest===cp.digest&&out.head===cp.snapshot.head);
 assert.equal(departure(dm,engine,cp,'stale'),null);
 for(const k of ['play','revision','ending','partyBuild','actor','sheets','clock','awards','creationRules',
   'resolution','owners','counts','grouped'])assert.deepEqual(out[k],s[k]);
 assert.deepEqual(out.options,cp.prefs.values);
 assert.deepEqual(out.log,dm.gameLog(state,0,Number.MAX_SAFE_INTEGER));
 for(const k of ['seed','history','world','npc','fight','effects','snapshot','doors','completed'])assert(!(k in out));
 for(const k of ['hero','ally']){
  assert.deepEqual(out.loads[k],dm.memberLoad(state,k,out.options.carry));
  for(const field of ['status','equipment','emerged','exhaustion','strain','drain','spentGrant'])
   assert.deepEqual(out.members[k][field],s.members[k][field]);
  for(const field of ['known','place','cells','position','facts','lines','attempts'])assert(!(field in out.members[k]));
 }
 assert.deepEqual(Object.keys(out.loot),Object.keys(out.owners));
 console.log(s.ending,s.revision,'witnessed groups',out.log.length,'owned',Object.keys(out.loot).length);
 out.sheets.hero.hp=1000;out.log.length=0;
 assert.equal(JSON.stringify(cp),before);
 const changed=structuredClone(cp);changed.snapshot.state.play.clock++;
 assert.throws(()=>departure(dm,engine,changed));
}
const partial=new Map();
const a=seed(dm,engine,null,'A',0,(n,get)=>{
 if([0,1,210,211,212,213].includes(n))partial.set(n,get());
});
check(a.cp);
assert.equal(departure(dm,engine,partial.get(213)),null); // Active award choice.
assert.equal(partial.get(213).snapshot.state.play.ending,'Escaped');
assert(partial.get(213).snapshot.state.play.awards.members.ally.queue.length||
 partial.get(213).snapshot.state.play.awards.members.hero.queue.length);
const b=seed(dm,engine,null,'B',0,(n,get)=>{if([183,201].includes(n))partial.set(n,get())});
check(b.cp);
assert.notEqual(a.cp.snapshot.state.play.resolution,b.cp.snapshot.state.play.resolution);
for(const n of [183,201])assert.equal(departure(dm,engine,partial.get(n)),null);
assert(partial.get(201).snapshot.state.play.members.ally.emerged);
const lost=branch(engine,partial.get(201),'survivor');
check(lost.cp);
assert.equal(lost.cp.snapshot.state.play.members.hero.status,'lost');
const defeat=branch(engine,partial.get(183),'defeat');
assert.equal(departure(dm,engine,defeat.cp),null);
console.log('Defeat refused',defeat.revision);
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.creator2;
const {profile}=require('../campaign/offline/departure75.cjs');
for(const [cls,sub] of [['pugilist','sweet-science'],['tarocchi','mau']]){
 let a=K.actor(K.defaults(cls));
 K.seedPack(a,44);
 for(const level of [2,3]){
  const {picks}=C.growth.options(a,level,{'growth-subclass':[sub]});
  a=C.growth.apply(a,{level,picks});
 }
 const full=C.profile(a).maxHp;
 assert.equal(profile(a).fullMaxHp,undefined);
 K.setFatigue(a,4);
 const before=structuredClone(a),p=profile(a);
 assert.equal(p.maxHp,Math.floor(full/2));assert.equal(p.fullMaxHp,full);
 assert.deepEqual(a,before);
 console.log(cls,'fatigue max',p.maxHp,'full',full);
}
