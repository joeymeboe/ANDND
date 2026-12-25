// One public board turn through the opt-in history and measured scene readers.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {open}=require('../../campaign/session-journal40.cjs');
const {connect}=require('../../campaign/spell-reader.cjs');
const {measured,admit}=require('../../campaign/spell-build/admission.cjs');
const {restore}=require('../../campaign/dm-spell-funding.cjs');
const {host,cleric,wizard}=require('../dm-spell-access.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {build}=require('../spell-world/encounter.cjs');

const play='d'.repeat(32),rules='6'.repeat(64),eligibleIds=['fire-bolt'];
const {initial,frame,g}=build('board','hero',2);
const {encounter,...state}=initial;
const history=host({hero:wizard('hero'),ally:cleric('ally')});
const {records,balances,spellItems,spellAwards,awardsActive}=history;
for(const k of ['hero','ally'])state.casters[k]={...restore(library,history,k),
  components:{freeHands:1,armorProficient:true,canSpeak:true,focusTypes:[],items:[]}};
for(const unit of Object.values(state.units))unit.place=g.id;
Object.assign(state,{spellItems,spellAwards,awardsActive,
  places:{[g.id]:{authorized:true,cells:g.observers.hero.cells}}});
g.permitted.hero=eligibleIds;
const geometryFor=()=>g;
const policies=measured(library,eligibleIds,()=>[{id:'guardian',label:'Guardian'}]);
const {plans,handlers}=admit(library,geometryFor,policies);
const options={library,geometryFor,plans,handlers,eligibleIds};
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-admission-'));
let store,draws=0;
function draw(sides){
  const roll=[[20,17],[10,6]][draws++];
  assert(roll);assert.equal(sides,roll[0]);return roll[1];
}
function reader(allowed=eligibleIds){
  return connect({store,play,rules,state,frame,ledger:{records,balances},
    options:{...options,eligibleIds:allowed},draw});
}
function request(view,verb){
  const {actor,stamp,revision,actions}=view;
  const choices=actions.filter(a=>a.verb===verb);
  assert.equal(choices.length,1);
  assert.match(choices[0].label,/Fire Bolt · Guardian · Cantrip/);
  return {actor,stamp,revision,id:choices[0].id,operation:String(revision+1).padStart(32,'0')};
}
try{
  store=open(dir);
  const live=reader(),menu=live.start();
  assert.equal(menu.actions.length,1);
  assert.deepEqual(reader([]).view().actions,[]);
  const review=live.choose(request(menu,'ability')),confirm=request(review,'confirm');
  const pending=live.snapshot();
  assert.deepEqual(pending.state.spellLedger.balances,balances);
  assert.equal(pending.state.turn.actions,1);
  assert.equal(pending.state.units.guardian.hp,50);
  // The existing button cannot authorize a cast after permission is withdrawn.
  g.permitted.hero=[];
  assert.throws(()=>live.choose(confirm));
  assert.equal(draws,0);
  g.permitted.hero=eligibleIds;
  assert.deepEqual(live.snapshot(),pending);
  const result=live.choose(confirm);
  store.close();store=open(dir);
  const reopened=reader();
  assert.deepEqual(reopened.choose(confirm),result);
  const {state:saved,changes}=reopened.snapshot();
  assert.equal(draws,2);assert.equal(saved.turn.actions,0);assert.equal(changes.action,false);
  assert.equal(saved.units.guardian.hp,44);assert.equal(changes.hp.guardian,44);
  assert.deepEqual(saved.units.shade,state.units.shade);
  assert.deepEqual(saved.casters,state.casters);
  assert.deepEqual(saved.spellLedger.records,records);
  assert.deepEqual(saved.spellLedger.balances.ally,balances.ally);
  assert.equal(saved.spellLedger.balances.hero.serial,balances.hero.serial+1);
  assert.doesNotMatch(JSON.stringify([menu,review,result]),/spellLedger|balances|records|shade|decision|approval|rolls/);
  console.log('PASS measured Fire Bolt, history filter, lost permission, one saved cast and cold retry');
}finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
