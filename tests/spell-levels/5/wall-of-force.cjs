'use strict';
const assert=require('node:assert/strict');
const H=require('../../../campaign/spell-levels/5/wall-of-force.cjs');
const W=require('../../../campaign/spell-world/space.cjs');
const {graph}=require('../../../campaign/spell-world/geometry.cjs');
const {setup,p}=require('../../spell-world/space.cjs');
const {cold,seats}=require('../../dm-spell-upper.cjs');
const travels=s=>graph(W.restricted(s,'room')).burst(p(0,0),50).some(t=>t.q===4);
let runs=0;
for(const actor of seats)for(const rank of [5,6,7]){
  const s={...setup(),clock:4},prep={clearOrigin:true};
  const q={id:H.id,rank,actor,place:'room',axis:'q',panels:[p(2,0)],revision:1};
  const {state,instance}=H.place(s,q,prep);
  assert.deepEqual(H.place(cold(s),q,prep),{state,instance});
  assert(travels(s));assert(!travels(state));
  for(const r of [0,1])for(const kind of ['walk','ray','spread'])
    assert(W.blocked(state,'room',p(3,r),p(2,r),kind));
  for(const reason of ['damage','dispel','expiry'])assert.throws(()=>H.end(state,2,instance,reason));
  for(const reason of ['lost-focus','disintegrate','expiry']){
    const current={...cold(state),clock:reason==='expiry'?604:5};
    const ended=H.end(current,2,instance,reason);
    assert(travels(ended));
    assert.throws(()=>H.end(ended,2,instance,reason));
    assert.deepEqual(ended.units,s.units);
  }
  assert.throws(()=>H.place(s,q,{clearOrigin:false}));
  for(const patch of [{rank:4},{place:'closed'},{panels:[]},{panels:[p(2,0),p(2,0)]},
     {panels:[p(2,0),p(4,0)]},{panels:Array(11).fill(p(2,0))}])assert.throws(()=>H.place(s,{...q,...patch},prep));
  const cut=cold(s);cut.units.large={place:'room',width:2,position:p(2,0)};
  assert.throws(()=>H.place(cut,q,prep));
  const pushed=H.place(cut,q,{...prep,pushes:[{id:'large',position:p(3,0)}]});
  assert.deepEqual(pushed.state.units.large.position,p(3,0));
  assert.equal(pushed.state.revision,2);assert.deepEqual(cut.units.large.position,p(2,0));
  assert.throws(()=>H.place(cut,q,{...prep,pushes:[{id:'large',position:p(4,0)}]}));
  runs++;
}
console.log('Wall of Force',runs,'both seats, route, propagation, legal push, expiry, disintegration and focus loss');
