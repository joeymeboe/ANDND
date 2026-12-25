// Only the new journal boundary. Reuse the verified acquisition histories
// and actual two-seat encounter frame. No player or private campaign input.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {open}=require('../campaign/session-journal40.cjs');
const {connect}=require('../campaign/spell-reader.cjs');
const {control}=require('./dm-spell-access.cjs');
const {restore}=require('../campaign/dm-spell-access.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {build}=require('./spell-world/encounter.cjs');
const play='9'.repeat(32),rules='2'.repeat(64);
function trial(actor,origin){
  const other=actor==='hero'?'ally':'hero';
  const {initial,frame,g}=build('board',actor,2);
  const {encounter,...state}=initial;
  const h=control(actor);
  const {records,balances,spellAwards,spellItems,awardsActive}=h;
  Object.assign(state,{spellAwards,spellItems,awardsActive});
  for(const k of [actor,other])state.casters[k]={...restore(library,h,k),
    components:{canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
      items:[{id:'pouch',owner:k,type:'components',quantity:1}]}};
  state.units[other].conditions=[{id:'poison-test',kind:'poisoned'}];
  g.permitted[actor]=['lesser-restoration','bless'];
  const options={library,geometryFor:()=>g,features:{'item-recovery':'Staff','award-recovery':'Charm',
    'feat-tce-fey-touched':'Fey Touched'},plans:()=>[
      {id:'bless',target:'Ally',targets:[other]},
      {id:'lesser-restoration',target:'Ally',targets:[other],condition:'poison-test'}]};
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-ledger-'));
  let store;
  const start=()=>{
    store?.close();store=open(dir);
    return connect({store,play,rules,state,frame,ledger:{records,balances},options,draw:()=>assert.fail('roll')});
  };
  try{
    const reader=start();
    let view=reader.start();
    assert.equal(view.actions.length,5);
    function request(verb,match){
      const selected=view.actions.filter(a=>a.verb===verb&&match.test(a.label));
      assert.equal(selected.length,1,JSON.stringify(view.actions));
      const {actor,stamp,revision}=view;
      return {actor,stamp,revision,id:selected[0].id,operation:String(revision+1).padStart(32,'0')};
    }
    view=reader.choose(request('ability',origin==='staff'?/Staff/:/Fey Touched · Slot 1/));
    assert.deepEqual(reader.snapshot().state.spellLedger.balances,balances);
    const confirm=request('confirm',/Confirm/);
    view=reader.choose(confirm);
    const resumed=start();
    assert.deepEqual(resumed.choose(confirm),view);
    assert.doesNotMatch(JSON.stringify(view),/spellLedger|records|balances|revision":1\b|poison-test|recovery|actorId/);
    const saved=resumed.snapshot().state,b=saved.spellLedger.balances;
    assert.equal(b[actor].serial,1);assert.deepEqual(b[other],balances[other]);
    assert.equal(saved.spellItems[0].remaining,origin==='staff'?6:8);
    assert.equal(saved.casters[actor].pools['slot-1'].remaining,origin==='staff'?2:1);
    assert.deepEqual(saved.spellAwards,spellAwards);
    assert.deepEqual(saved.casters[actor].pools,restore(library,{...h,balances:b},actor).pools);
    assert(!saved.casters[actor].grants.some(r=>r.itemInstance||r.award||r.staffInstance));
    console.log('PASS',actor,origin,'review free, single durable debit, other balances intact');
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
trial('hero','feat');
trial('ally','staff');
