'use strict';
// Check ordinary, pre-Mystic reader isolation with a disposable journal.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const {stage}=require('../campaign/mystic/powers-stage.cjs');
const dm=require('../campaign/dm-house43.cjs').open();
const world=require('../campaign/room-house43.cjs').open(dm);
const draft=K.party(K.defaults('fighter'),{...K.defaults('fighter'),name:'Will'});
const play='d'.repeat(32),width=320;
const dir=fs.mkdtempSync(join(tmpdir(),'andnd-prior-'));
let db;
try{
  db=require('../campaign/session-desktop40.cjs').open(dir,dm,world);
  const start=db.handle({play,width,op:'new',draft});
  const choice=start.actions.find(c=>c.verb==='finish').id;
  const before=db.handle({play,width,op:'choose',choice,stamp:start.stamp,operation:'1'.repeat(32)});
  assert(before.pending);db.close();
  const h=stage();
  assert.notEqual(h.dm.revision,dm.revision);
  assert.throws(()=>h.open(dir,[{dm,world}]));
  db=h.open(dir,[{dm,world,resumeOnly:true,modernRooms:true}]);
  const after=db.handle({play,width,op:'resume'});
  assert.equal(after.stamp,before.stamp);assert.deepEqual(after.actions,before.actions);
  assert.deepEqual(after.sheet,before.sheet);
  assert(!after.sheet.counters.some(t=>t.id==='psi'));
  console.log('N17D · ordinary pending save reopens with the original reader and unchanged stamp, choices and sheet');
}finally{db?.close();fs.rmSync(dir,{recursive:true,force:true})}
