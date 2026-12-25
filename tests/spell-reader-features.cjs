'use strict';
// Two new payment rows. Reuse the feature owner's authorized synthetic
// histories. The paired actor sees the price, never the acquisition proof.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {open}=require('../campaign/session-journal40.cjs');
const {connect}=require('../campaign/spell-reader.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {build}=require('./spell-world/encounter.cjs');
const {restore}=require('../campaign/dm-spell-funding.cjs');
const {example}=require('./dm-spell-funding.cjs');
const rules='8'.repeat(64),play='7'.repeat(32);
function run(actor,monk){
  const {initial,frame,g}=build('board',actor,2),{encounter,...state}=initial;
  const {q,s,other,authority,handler}=example(actor,monk);
  const {records,balances,spellItems,spellAwards}=authority;
  Object.assign(state,{spellItems,spellAwards,turnNo:1});
  for(const k of [actor,other])
    state.casters[k]={...restore(library,authority,k),components:s.casters[k].components};
  if(!monk){
    state.units.guardian.saves={wis:2};
    state.compulsionHearing={...s.compulsionHearing,stamp:state.sceneStamp};
  }
  g.permitted[actor]=[q.id];
  const name=monk?'Eternal Mountain Defense':'Bewitching Whispers';
  const cost=monk?'5 ki (17 left)':'Pact slot 4 (2 left) + 1 use per long rest';
  const options={library,geometryFor:()=>g,handlers:[handler],features:{[q.provider]:name},
    plans:()=>[{id:q.id,targets:q.targets,target:monk?'Self':'Guardian'}]};
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-feature-'));
  let store,reader,view,rolls=0;
  function reopen(){
    store?.close();store=open(dir);
    reader=connect({store,play,rules,state,frame,options,ledger:{records,balances},draw:()=>{rolls++;return 1}});
  }
  function choose(verb){
    const {actions,actor,revision,stamp}=view;
    const action=actions.find(a=>a.verb===verb&&a.label.includes(name)&&a.label.includes(cost));
    assert.ok(action,JSON.stringify(actions));
    const request={actor,revision,stamp,id:action.id,operation:String(revision+1).padStart(32,'0')};
    view=reader.choose(request);
    return request;
  }
  try{
    reopen();view=reader.start();
    choose('ability');
    assert.deepEqual(reader.snapshot().state.spellLedger,{records,balances});
    const paid=choose('confirm'),count=rolls;
    reopen();assert.deepEqual(reader.choose(paid),view);
    const next=reader.snapshot().state,book=next.spellLedger;
    assert.equal(rolls,count);assert.equal(book.balances[actor].serial,1);
    assert.deepEqual(book.records[other],records[other]);
    assert.deepEqual(book.balances[other],balances[other]);
    assert.equal(book.records[actor].features.serial,1);
    if(monk)assert.equal(book.records[actor].features.ki,12);
    else{
      assert(book.records[actor].features.used.includes(q.provider));
      assert.equal(next.casters[actor].pools.pact.remaining,1);
    }
    assert(!next.casters[actor].grants.some(r=>r.special));
    assert.doesNotMatch(JSON.stringify(view),/spellLedger|optionalfeature|heardBy/);
    console.log('PASS',name,cost,'recovered once');
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
for(const [actor,monk] of [['hero',true],['ally',false]])
  if(!process.argv[2]||process.argv[2]===actor)run(actor,monk);
