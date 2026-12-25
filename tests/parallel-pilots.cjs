// Cross-project contract checks. No private content, storage, provider or device.
'use strict';
const assert=require('node:assert/strict');
const {Characters}=require('../campaign/game-runtime.cjs');
const {fixture}=require('../tools/architecture_audit/code/journey54.cjs');
const rules=require('../campaign/rules-expansion/index.cjs').createRules(Characters);
const {build}=require('../campaign/world3d.cjs');
const geometry=require('../campaign/world3d-sample.json');

const K=Characters.house43.creator;
const f=fixture({partyBuild:K.party(K.defaults('ranger'),K.defaults('pugilist'))});
f.train();
const {dm,state}=f,head=dm.head(state);
const cold=require('../campaign/dm-house43.cjs').open();
const restored=cold.restore(structuredClone(state),head);
const low=['store',1,2],high=['loft',4,2];
const threshold={kind:'passive',ability:'wis',skill:'Perception',dc:15};
function listeners(play,closed){
  const floor=build(geometry,{closed});
  return Object.keys(play.play.sheets).filter(id=>floor.audible(low,high,20)&&
    rules.resolve(play.play.sheets[id],threshold,[]).success);
}
assert.deepEqual(listeners(state,false),['hero']);
assert.deepEqual(listeners(restored,false),['hero']);
assert.deepEqual(listeners(restored,true),[]);
assert.equal(cold.head(restored),head);
console.log('PASS restored expedition sheets · a closed hatch blocks detection independent of passive score');

// A transfer of control does not copy grants or change ownership of inventory.
assert.deepEqual(restored.play.sheets,state.play.sheets);
assert.deepEqual(restored.play.owners,state.play.owners);
const saved=structuredClone(state.play.sheets);
for(const actor of ['ally','hero']){
  f.act(f.offers().find(a=>a.op==='switch'));f.resume();
  assert.equal(f.state.play.actor,actor);assert.deepEqual(f.state.play.sheets,saved);
}
assert.throws(()=>cold.restore(structuredClone(f.state),head));
console.log('Control transfer and return preserve earned profiles and stale-head protection.');
