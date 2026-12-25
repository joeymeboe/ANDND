'use strict';
// Interrupt the actual paired writer between review and confirmation.
// Only synthetic data and a new, disposable SQLite directory are used.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const desktop=require('../campaign/session-desktop40.cjs');
const {fixture,cast}=require('./spell-house-return.cjs');
const {transfer}=require('../campaign/spell-house-transfer.cjs');

const base=fixture(),{play,draft,dm,ordinary,head,library}=base;
const isolated=cast(base,'Mage Armor · Self');
const width=320;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-spell-transfer-'));
const file=path.join(dir,'sessions.sqlite3');
let session,choices=0;
function reopen(){
  session?.close();
  session=desktop.open(dir,dm);
}
function send(operation='a'.repeat(32)){
  const handle=q=>{
    const view=session.handle(q);
    if(q.op==='choose'&&++choices===1)throw Error('Simulated lost review reply.');
    return view;
  };
  return transfer({dm,ordinary,head,library,reader:isolated.reopen(),
    session:{...session,handle},operation,width});
}
try{
  reopen();
  const start=session.handle({op:'new',play,draft,width});
  assert.equal(start.revision,0);assert.equal(start.sheet.slots[0],2);
  assert.throws(send,/Simulated lost review reply/);
  assert.equal(choices,1);
  reopen();
  const pending=session.handle({op:'resume',play,width});
  assert.equal(pending.revision,1);assert(pending.pending);
  assert.deepEqual(pending.sheet.slots,start.sheet.slots);
  assert.throws(()=>send('b'.repeat(32)),/House handoff changed/);
  assert.equal(choices,1);
  assert.deepEqual(session.handle({op:'resume',play,width}),pending);
  const paid=send();
  assert.equal(paid.revision,2);assert(!paid.pending);
  assert.equal(paid.sheet.slots[0],1);assert.equal(choices,2);
  assert.equal(paid.sheet.effects.filter(t=>t.startsWith('Mage Armor ·')).length,1);
  assert.equal(paid.sheet.ac,isolated.reader.view().sheet.ac);
  assert(paid.sheet.ac>start.sheet.ac);
  const bytes=fs.readFileSync(file);
  reopen();
  assert.deepEqual(send(),paid);
  assert.equal(choices,2);
  assert(bytes.equals(fs.readFileSync(file)));
  console.log('PASS Mage Armor transfer, lost review reply, one debit and unchanged cold retry.');
}finally{
  session?.close();
  fs.rmSync(dir,{recursive:true,force:true});
}
