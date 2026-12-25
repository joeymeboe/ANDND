'use strict';
const assert=require('node:assert/strict');
const {compile}=require('../campaign/mapmaking/v2/unified/index.cjs');
const {create,replay}=require('../campaign/mapmaking/v2/unified/reader.cjs');
const {geo,ok}=compile({version:1,feet:5,entry:['dock',1,0],
  floors:[{id:'dock',layer:4,height:0,rows:['.######','.......','##...##']}],
  inventory:[{kind:'chest',floor:'dock',id:'box',zone:[0,0,0,0]}],
  actions:[{id:'open',prop:'box'},{id:'alarm',at:['dock',1,3],encounter:'watch'}],
  occupants:[{id:'patrol',at:['dock',1,6]}],
  doors:[{id:'door',a:['dock',1,0],b:['dock',1,1]}]});
assert(ok);
const hooks={trigger:a=>({foes:['patrol'],result:a.encounter}),action:a=>({opened:a.prop})};
const r=create(geo,{speed:20},hooks),first=r.head;
const act={type:'act',id:'open'};
assert.equal(r.dispatch(act).events[0].result.opened,'box');
assert.throws(()=>r.dispatch(act,first),/stale/);
assert.throws(()=>r.dispatch(act),/unavailable/);
const move=to=>r.dispatch({type:'move',to});
const goal=[4,1,1];
assert.equal(r.query(goal).cost,25);
r.dispatch({type:'gate',id:'door',open:false});
assert.equal(r.query(goal).path.length,0);
r.dispatch({type:'gate',id:'door',open:true});
const crossing=move(goal);
assert.equal(crossing.reason,'trigger');assert.equal(crossing.cost,15);
assert.deepEqual(r.state.active,['watch']);
const retreat=move(geo.entry);
assert.equal(retreat.reason,'budget');assert.equal(r.state.remaining,0);
const end=r.dispatch({type:'end'});
assert.equal(end.events[0].cost,15);assert.equal(r.state.turn,2);
assert.equal(r.state.remaining,20);
move(geo.entry);
assert.equal(r.state.fired.length,1);
const save=JSON.parse(JSON.stringify(r.save()));
const restored=replay(geo,save,hooks);
assert.deepEqual(restored.state,r.state);assert.equal(restored.head,r.head);
assert.throws(()=>replay({...geo,revision:'other'},save,hooks),/wrong map/);
assert.throws(()=>replay(geo,{...save,head:first},hooks),/invalid save/);
save.decisions[0].head=first;
assert.throws(()=>replay(geo,save,hooks),/invalid decision/);
console.log('Map rehearsal passed with one action, trigger, retreat, pursuit and replay.');
