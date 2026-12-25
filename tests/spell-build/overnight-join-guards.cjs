'use strict';
// The shared lookup's settlement changed for both the ordinary and ritual readers.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {prepare,scene}=require('./overnight-join-time.cjs');
const journal=require('../../campaign/session-journal40.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'field-timing-'));
let store;
function request({actions,actor,revision,stamp},verb){
  const candidates=actions.filter(a=>a.verb===verb);assert.equal(candidates.length,1);
  return {actor,revision,stamp,id:candidates[0].id,operation:String(revision+1).padStart(32,'0')};
}
try{
  const D=prepare(dir),draw=()=>assert.fail('unexpected die');
  const {config}=scene('alarm');
  config.state.casters.hero.components.items=config.state.casters.hero.components.items.filter(x=>x.type!=='book');
  function db(name){store?.close();store=journal.open(path.join(dir,name));return store}
  const ritual=D.openTimed({...config,store:db('ritual'),draw});
  assert(!ritual.start().actions.some(a=>a.verb==='ability'));
  const normal=D.openMore({...config,store:db('slot'),draw});
  const first=normal.start(),before=normal.snapshot().state;
  assert(!first.actions.some(a=>a.label.includes('Ritual')));
  const held=normal.choose(request(normal.choose(request(first,'ability')),'confirm'));
  assert.equal(normal.snapshot().state.pending.remaining,60);
  normal.advance(held.revision,'a'.repeat(32));
  const n=normal.snapshot().state;
  assert.equal(n.clock,60);assert.equal(n.fieldHost.clock,60);
  assert(n.effects.some(e=>e.spell==='alarm'&&e.start===60));
  assert.equal(n.casters.hero.pools['slot-1'].remaining,before.casters.hero.pools['slot-1'].remaining-1);
  const z=scene('plant-growth').config,approve=z.approvedFor;
  z.approvedFor=s=>approve(s).map(x=>({...x,record:{...x.record,calendarReviewed:false}}));
  const unpaid=D.openTimed({...z,store:db('calendar'),draw});
  assert(!unpaid.start().actions.some(a=>a.verb==='ability'));
  console.log('PASS missing book denies ritual, prepared slot Alarm settles at 60 s with one debit, missing calendar denies enrichment.');
}finally{store?.close();fs.rmSync(dir,{force:true,recursive:true})}
