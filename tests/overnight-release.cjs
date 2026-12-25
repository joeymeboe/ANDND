'use strict';
// Use two staged release roots and a disposable SQLite journal. The old
// reader owns the pending command. Replay it through the new public labels.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {release}=require('../campaign/mapmaking/v2/release/manage.cjs');
const [old,next]=process.argv.slice(2).map(name=>release(name));
assert(old&&next&&old!==next);
const load=(root,name)=>require(path.join(root,'campaign',name+'.cjs'));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-release-check-'));
const K=load(old,'game-runtime').Characters.house43.creator;
const draft=K.party({...K.defaults('cleric'),name:'Robin'},{...K.defaults('wizard'),name:'Tess'});
const play='a'.repeat(32);
let db,wire;
function use(root){
  db?.close();
  db=load(root,'session-desktop40').openPlaytest(path.join(dir,'saves'));
  wire=load(root,'session-zero44').playReply;
}
function send(q){
  const reply=JSON.parse(wire(db,'e'.repeat(32),{play,width:320,orbit:1,floor:1,...q}));
  assert(reply.view,'missing play reply');
  return reply.view;
}
const ids=v=>v.actions.map(({id,verb})=>[id,verb]);
const choose=(v,a,op)=>({op:'choose',choice:a.id,stamp:v.stamp,operation:op.repeat(32)});
try{
  use(old);
  const start=send({op:'new',draft});
  const offer=start.actions.find(a=>a.label.startsWith('Guidance · Next'));
  assert(offer);
  const pending=send(choose(start,offer,'1'));
  assert(pending.pending);
  use(next);
  const restored=send({op:'resume'});
  assert.equal(restored.stamp,pending.stamp);
  assert.deepEqual(ids(restored),ids(pending));
  // Reader 21 appends the action after the die. Preserve the entire quote
  // and require exactly one die on both sides of an upgrade.
  const quoted=offer.label.split(' · ').includes('+1d4')?offer.label:offer.label+' · +1d4';
  assert.equal(restored.actions[0].label,'Confirm · '+quoted);
  assert.equal(restored.actions[0].label.split(' · ').filter(t=>t==='+1d4').length,1);
  if(offer.label.endsWith(' · Action'))assert.equal(pending.actions[0].label,restored.actions[0].label);
  const request=choose(restored,restored.actions[0],'2');
  const paid=send(request);
  assert(paid.sheet.effects.some(s=>s.startsWith('Guidance · concentrating')));
  assert(!paid.pending);
  use(next);
  assert.throws(()=>send(request));
  assert(db.hasReceipt(play,paid.revision,request.operation));
  assert.equal(send({op:'resume'}).stamp,paid.stamp);
  use(old);
  const rollback=send({op:'resume'});
  assert.equal(rollback.stamp,paid.stamp);
  assert.deepEqual(ids(rollback),ids(paid));
  assert.deepEqual(rollback.sheet,paid.sheet);
  use(next);
  const fresh='b'.repeat(32);
  const created=send({op:'new',play:fresh,draft});
  use(next);
  assert.equal(send({op:'resume',play:fresh}).stamp,created.stamp);
  db.close();db=null;
  const journal=load(next,'session-journal40').open(path.join(dir,'saves'));
  try {
    assert.equal(journal.read(play).snapshot.adapter,load(old,'dm-house43').open().revision);
    assert.equal(journal.read(fresh).snapshot.adapter,load(next,'dm-house43').open().revision);
  }finally{journal.close()}
  console.log('PASS old pending spell, same IDs with preview, single commit, cold retry, rollback and new campaign reader.');
}finally{db?.close();fs.rmSync(dir,{recursive:true,force:true})}
