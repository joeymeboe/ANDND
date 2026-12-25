'use strict';
// One disposable reader. Both the staff bearer and the reacting caster
// come from acquisition records, including after each dropped reply.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {open}=require('../campaign/session-journal40.cjs');
const {connect}=require('../campaign/spell-reader.cjs');
const {start,restore}=require('../campaign/dm-spell-access.cjs');
const counter=require('../campaign/spell-levels/3/counterspell.cjs');
const {control,known}=require('./dm-spell-access.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {build}=require('./spell-world/encounter.cjs');

const play='4'.repeat(32),rules='7'.repeat(64),id='lesser-restoration';
function setup(){
const {initial,frame,g}=build('board','hero',2);
const {encounter,...state}=initial;
const h=control('hero');
h.records.ally=known('ally','sorcerer',5);
h.records.ally.steps.at(-1).learn=[counter.id];
h.balances=start(library,h.records);
const {records,balances,spellItems,spellAwards,awardsActive}=h;
Object.assign(state,{spellItems,spellAwards,awardsActive,counterOffers:{ally:['hero']}});
for(const actor of ['hero','ally'])state.casters[actor]={...restore(library,h,actor),
  components:{canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],items:[]}};
state.units.ally.conditions=[{id:'toxin',kind:'poisoned'}];
g.permitted.hero=[id];g.permitted.ally=[counter.id];
const options={library,handlers:[counter],geometryFor:()=>g,
  features:{'item-recovery':'Staff','award-recovery':'Charm'},
  plans:()=>[{id,targets:['ally'],target:'Ally',condition:'toxin'}]};
return {state,frame,ledger:{records,balances},options,h};
}
module.exports={setup};
if(require.main===module){
const {state,frame,ledger:{records,balances},options,h}=setup();
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-ledger-interrupt-'));
let store,reader,view;
function reopen(){
  store?.close();store=open(dir);
  reader=connect({store,play,rules,state,frame,ledger:{records,balances},options,
    draw:()=>assert.fail('unexpected draw')});
}
function tap(verb,text){
  const rows=view.actions.filter(a=>a.verb===verb&&a.label.includes(text));
  assert.equal(rows.length,1,JSON.stringify(view.actions));
  const {revision,actor,stamp}=view;
  const q={revision,actor,stamp,id:rows[0].id,operation:String(revision+1).padStart(32,'0')};
  view=reader.choose(q);
  assert.equal(view.revision,revision+1);
  assert.doesNotMatch(JSON.stringify(view),/spellLedger|balances|spellItems|spellAwards|recovery|toxin/);
  if(verb==='confirm'){
    const saved=reader.snapshot();
    reopen();
    assert.deepEqual(reader.view(),view);
    assert.deepEqual(reader.choose(q),view);
    assert.deepEqual(reader.snapshot(),saved);
  }
}
try{
  reopen();view=reader.start();
  const original=reader.snapshot().state;
  const expected=structuredClone(original);
  const price='Staff · 2 charges · 8 left';
  tap('ability',price);
  assert.deepEqual(reader.snapshot().state.spellItems,original.spellItems);
  assert.deepEqual(reader.snapshot().state.spellLedger,original.spellLedger);
  tap('confirm',price);
  expected.spellItems[0].remaining=6;
  function paid(){
    const {state:s}=reader.snapshot();
    assert.deepEqual(s.spellItems,expected.spellItems);
    assert.deepEqual(s.spellAwards,original.spellAwards);
    assert.deepEqual(s.spellLedger.records,original.spellLedger.records);
    assert.deepEqual(s.casters,expected.casters);
    for(const actor of ['hero','ally']){
      const restored=restore(library,{...h,...s.spellLedger},actor);
      assert.deepEqual(restored.pools,s.casters[actor].pools);
    }
    assert.equal(s.turn.actions,0);
    assert.deepEqual(s.units.ally.conditions,original.units.ally.conditions);
    return s;
  }
  const pending=paid();
  assert.ok(pending.interrupt);
  assert.equal(view.actor,'ally');
  assert.equal(pending.spellLedger.balances.hero.serial,1);
  assert.deepEqual(pending.spellLedger.balances.ally,balances.ally);
  const reaction='Counterspell · Slot 3 · 2 left';
  tap('reaction',reaction);
  assert.deepEqual(reader.snapshot().state.spellLedger,pending.spellLedger);
  tap('confirm',reaction);
  expected.casters.ally.pools['slot-3'].remaining=1;
  const done=paid();
  assert.equal(view.actor,'hero');
  assert.equal(view.pending,false);
  assert.ok(done.last.countered);
  assert.deepEqual(done.spellLedger.balances.hero,pending.spellLedger.balances.hero);
  assert.equal(done.spellLedger.balances.ally.serial,1);
  assert.equal(done.spellLedger.balances.ally.used['slot-3'].n,1);
  const {events}=store.read(play).snapshot.record;
  assert.deepEqual(events.map(e=>e.resolved.kind),['review','cast','consider','counter']);
  console.log('PASS joined ledger, interrupted staff grant, one charge payment and one counter slot after retries.');
}finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
