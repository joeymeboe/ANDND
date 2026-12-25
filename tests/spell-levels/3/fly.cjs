'use strict';
const assert=require('node:assert/strict'),fly=require('../../../campaign/spell-levels/3/fly.cjs');
const {one}=require('../../spell-levels.cjs'),{p,unit}=require('../../spell-world/scenes.cjs');
const {resolve}=require('../../../campaign/spell-focus.cjs');
const support=(_,from)=>p(from.q,from.r);
const cells=[p(0,0),p(1,0),p(1,1),p(0,1),p(-1,0),p(2,0)];
const ids=['hero','ally','one','two','three','far'];
const entities=ids.map((id,i)=>({...unit(id,cells[i],'ally'),willing:true}));
const scene={id:'public',revision:1,cells,entities,ray:()=>({visible:false,clear:true,cover:0}),known:()=>true,knownPoint:()=>true};
for(const rank of one('fly').scope.castRanks){
  const {target}=fly.spec({rank}),picked=ids.slice(0,rank-2);
  assert.deepEqual(fly.bind(scene,'hero',target,picked).result.ids,picked);
  assert.throws(()=>fly.bind(scene,'hero',target,ids.slice(0,rank-1)));
  assert.throws(()=>fly.bind(scene,'hero',target,['far']));
  const bad=structuredClone(entities);bad[0].willing=false;
  assert.throws(()=>fly.bind({...scene,entities:bad},'hero',target,['hero']));
}
const state={clock:2,revision:9,casters:{hero:{actor:'hero'}},units:{
  hero:{position:p(0,0,4)},ally:{position:p(1,0)},one:{position:p(1,1,8),otherFlight:true}},
  effects:['hero','ally','one'].map(target=>({target,spell:'fly',caster:'hero',concentration:true,instance:3,until:600}))};
const end=resolve(state,{reason:'release',revision:9,actor:'hero',instance:3},()=>assert.fail());
const pending=fly.falls(state,end,support);
assert.deepEqual(pending,[{id:'fall-10-hero',actor:'hero',from:p(0,0,4),landing:p(0,0),feet:20}]);
const restored=JSON.parse(JSON.stringify({...end,pending}));
assert.deepEqual(fly.falls(restored,{...restored,revision:11},support),[]);
assert.deepEqual(fly.falls(state,{...end,effects:[state.effects[0]]},support),[]);
assert.throws(()=>fly.falls(state,end,()=>null));
assert.deepEqual(fly.falls(state,{...state,clock:600,revision:10},support),pending);
console.log('PASS Fly willing touch and upcasts, 20-foot fall queued once on expiry/release, grounded/independent flight and missing floor.');
