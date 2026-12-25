'use strict';
// Consecutive checkouts must work after either half of a native pair was
// durably committed. No connection to an installed or personal game.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const desktop=require('../campaign/session-desktop40.cjs');
const {fixture,cast}=require('./spell-house-return.cjs');
const {prepare}=require('../campaign/spell-house-return.cjs');
const {transfer}=require('../campaign/spell-house-transfer.cjs');
const {canCarry}=require('../campaign/spell-house-field.cjs');
const {elapsed}=require('../campaign/dm-house-lifecycle43.cjs');
const base=fixture(),{dm,library,play,draft}=base;
function follow(previous,prefix){
  const isolated=cast(previous,prefix),reader=isolated.reopen();
  const done=previous.finish(reader,previous.head);
  const next={dm,library,...done,...prepare({dm,library,...done})};
  return {previous,reader,next};
}
const a=follow(base,'Mage Armor · Self'),b=follow(a.next,'Longstrider · Self');
const end=b.next.ordinary.play;
assert.equal(end.clock,12);
assert.deepEqual(end.buffs.map(r=>[r.spell,r.left]),[['mage-armor',4798],['longstrider',599]]);
assert.equal(b.reader.view().sheet.ac,a.reader.view().sheet.ac);
assert.equal(b.reader.view().sheet.speed,a.reader.view().sheet.speed+10);
assert.equal(b.reader.view().sheet.effects.length,2);
assert.equal(end.sheets.hero.slots[0],0);
assert.deepEqual(b.next.offers,[]);
assert.throws(()=>a.next.finish(b.reader,base.head));
const tampered=structuredClone(b.reader.snapshot());
tampered.state.fieldHost.buffs[0].left++;
assert.throws(()=>a.next.finish({snapshot:()=>tampered},a.next.head));
const reverse=follow(follow(base,'Longstrider · Pip').next,'Mage Armor · Self');
assert.deepEqual(reverse.next.ordinary.play.buffs.map(r=>[r.target,r.left]),[['ally',598],['hero',4799]]);
const another=follow(follow(base,'Longstrider · Self').next,'Longstrider · Pip');
assert.deepEqual(another.next.ordinary.play.buffs.map(r=>[r.target,r.left]),[['hero',598],['ally',599]]);
const aged={buffs:structuredClone(end.buffs)};
elapsed(aged,3593);
assert(canCarry(aged));assert.equal(aged.buffs[1].seconds,5);
elapsed(aged,1);assert.equal(aged.buffs.length,1);
const prior=aged.buffs[0];
for(const bad of [[prior,prior],...[{spell:'unsupported'},{target:'other'},{hp:1},{seconds:6},{left:0}]
  .map(fields=>[{...prior,...fields}])])assert(!canCarry({buffs:bad}));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-spell-chain-'));
let session,choices=0;
const receipts=[];
function reopen(){session?.close();session=desktop.open(dir,dm)}
function send({previous,reader},op,drop=false){
  const handle=q=>{
    const reply=session.handle(q);
    if(q.op==='choose'){
      choices++;
      receipts.push([play,reply.revision,q.operation]);
      if(drop&&reply.revision===4)throw Error('lost confirmation');
    }
    return reply;
  };
  return transfer({...previous,reader,session:{...session,handle},operation:op.repeat(32),width:390});
}
try{
  reopen();
  session.handle({op:'new',play,draft,width:390});
  assert.equal(send(a,'a').revision,2);
  assert.throws(()=>send(b,'b',true),/lost confirmation/);
  reopen();
  assert.throws(()=>send(a,'a'),/handoff changed/);
  assert.throws(()=>send(b,'c'),/handoff changed/);
  const final=send(b,'b');
  assert.equal(final.revision,4);assert.equal(final.sheet.slots[0],0);
  assert.equal(final.sheet.effects.length,2);
  assert.equal(choices,4);
  for(const receipt of receipts)assert(session.hasReceipt(...receipt));
  assert.deepEqual(session.handle({op:'resume',play,width:390}),final);
  console.log('PASS consecutive field effects, both orders, separate targets, partial expiry, four durable receipts and lost confirmation.');
}finally{
  session?.close();
  fs.rmSync(dir,{recursive:true,force:true});
}
