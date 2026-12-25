'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const W=require('../../campaign/spell-world/targets.cjs'),F=require('./scenes.cjs');
const {board,split,order,area,at,p}=F;
test('measured order and cover, same-revision move still in range and changed choice',()=>{
  const a=W.bind(board(),'hero',split,order);
  assert.deepEqual(a.result,{ids:['second','first'],cells:[],cover:[0,2]});
  assert.deepEqual(W.verify(a,board(),'hero',split,order),a.result);
  assert.deepEqual(W.bind(board({moved:true}),'hero',split,order).result,a.result);
  assert.throws(()=>W.verify(a,board({moved:true}),'hero',split,order),/selection changed/);
  assert.throws(()=>W.verify(a,board(),'hero',split,order.slice().reverse()),/selection changed/);
  assert.throws(()=>W.verify(a,board(),'hero',split,['unseen','second']),/Invalid spell target/);
});
test('exact mask and equal observer previews regardless of a concealed occupant',()=>{
  const args=['hero',area,[],at];
  const hidden=W.bind(board(),...args);
  assert.deepEqual(hidden.result.ids,['first','second','unseen']);
  const safe=W.preview(board(),...args);
  assert.deepEqual(safe,{ids:['first','second'],cells:[p(1,1),p(2,1),p(3,1),p(2,2),p(3,2),p(1,3),p(2,3),p(3,3)]});
  assert.equal(JSON.stringify(safe),JSON.stringify(W.preview(board({concealed:false}),...args)));
});
test('measured field needs a reviewed ray and seat, no changes to either input',()=>{
  const frame=F.field(),before=structuredClone(frame);
  const args=['ally',{kind:'creature',range:5},['hero']];
  assert.deepEqual(W.bind(W.field(frame),...args).result.ids,['hero']);
  assert.deepEqual(frame,before);
  frame.rays=frame.rays.filter(r=>r.from.q!==1||r.to.q!==0);
  assert.throws(()=>W.bind(W.field(frame),...args));
  delete frame.observers.ally;
  assert.throws(()=>W.preview(W.field(frame),'ally',{kind:'self',range:0},[]));
});
