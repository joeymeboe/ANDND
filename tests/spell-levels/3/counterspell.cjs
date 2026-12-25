'use strict';
const assert=require('node:assert/strict');
const {resolve,spec}=require('../../../campaign/spell-levels/3/counterspell.cjs');
const {field}=require('../../spell-world/scenes.cjs'),W=require('../../../campaign/spell-world/targets.cjs');
const {one}=require('../../spell-levels.cjs');
const none=()=>assert.fail('unexpected draw');
for(const rank of one('counterspell').scope.castRanks){
  const {target}=spec({rank}),g=field();
  const scene=W.field(g);assert.deepEqual(W.bind(scene,'hero',target,['ally']).result.ids,['ally']);
  assert.throws(()=>W.bind(scene,'hero',target,['missing']));
  assert.throws(()=>W.bind({...scene,ray:()=>({clear:true,visible:false,cover:0})},'hero',target,['ally']));
  assert.deepEqual(resolve({rank,incomingRank:rank},none),{stopped:true,check:null});
  for(const pass of [false,true]){
    const r=resolve({rank,incomingRank:rank+1,mod:4},n=>{assert.equal(n,20);return rank+6+Number(pass)});
    assert.equal(r.stopped,pass);assert.equal(r.check.dc,11+rank);
  }
}
// Outer 6, first counter 4, last counter 3. Test the roll only for the
// surviving reaction. A countered counter never makes a second roll.
for(const success of [true,false]){
  const tape=[success?10:9,12];
  const counter=resolve({rank:3,incomingRank:4,mod:4},()=>tape.shift());
  const rootBlocked=!counter.stopped&&resolve({rank:4,incomingRank:6,mod:4},()=>tape.shift()).stopped;
  assert.equal(rootBlocked,!success);assert.equal(tape.length,Number(success));
}
console.log('PASS 3–7 automatic/cross-threshold checks, sight and two nested resolutions without extra rolls. Stack payments separate.');
