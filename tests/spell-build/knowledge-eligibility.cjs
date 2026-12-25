'use strict';
// Exercise only the new boundary with the prior wizard and cleric histories.
const assert=require('node:assert/strict');
const lib=require('../spell-source-join.cjs');
const {host,cleric,wizard}=require('../dm-spell-access.cjs');
const {pilot}=require('../spell-engine/pilot.cjs');
const Funding=require('../../campaign/dm-spell-funding.cjs');
const {attach}=require('../../campaign/spell-ledger.cjs');
const {ledger}=require('../../campaign/spell-build/integration/knowledge-eligibility.cjs');
const {admit}=require('../../campaign/spell-build/admission.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {view}=require('../dm-spell-instant.cjs');
const {options}=require('../../campaign/spell-options.cjs');
const id='charm-person';
const history=host({hero:wizard('hero'),ally:cleric('ally')});
const {state}=pilot('hero');
for(const actor of ['hero','ally']){
  state.casters[actor]={...Funding.restore(lib,history,actor),components:{
    freeHands:1,canSpeak:true,items:[],focusTypes:[],armorProficient:true}};
}
for(const u of Object.values(state.units))Object.assign(u,{place:'room',conditionImmunities:[],saves:{wis:0}});
Object.assign(state,{places:{room:{authorized:true,cells:Object.values(state.units).map(u=>u.position)}},
  sceneStamp:'review-1',spellItems:[],spellAwards:[]});
const s=attach(lib,state,history);
const geometry=x=>({mode:x.context,stamp:'review-1',id:'room',actor:'hero',observers:{
  hero:{ids:['hero','guardian']},ally:{ids:['ally']}},permitted:{hero:[id,'identify'],ally:[id]}});
const inventory=ledger(lib,geometry,[id,'identify']);
function ritual(){
  const cold=x=>JSON.parse(JSON.stringify(x));
  const initial=cold({...s,context:'field'});
  initial.casters.hero.components.items=['book','pearl','owl-feather'].map(type=>({
    id:type,owner:'hero',quantity:1,type,copper:type==='pearl'?10000:0}));
  const proof={target:'hero',continuous:true,touch:true,findings:{
    actor:'hero',subject:'hero',permitted:true,complete:true,spells:[]}};
  const {plans,handlers}=admit(lib,geometry,[{id:'identify',offers:()=>[{target:'Self',targets:['hero'],proof}]}]);
  const engine=create(lib,u=>({...view(u),id:'room'}),handlers);
  const [{choice}]=options({library:lib,plans,inventory}).candidates(initial);
  assert.equal(choice.mode,'ritual');
  const start=inventory.project(initial,choice),quote=engine.quote(start,choice);
  const pending=engine.commit(start,choice,quote,null);
  const resume=cold(engine.progress(pending,pending.revision,600,false));
  assert.equal(resume.pending.remaining,60);
  assert.equal(resume.witnesses,undefined);
  assert.deepEqual(inventory.routes(resume,'identify'),[]);
  const out=engine.progress(resume,resume.revision,60,false);
  assert.deepEqual(out.witnesses,{hero:['No active spells.']});
  assert.deepEqual(out.casters.hero,initial.casters.hero);
  assert.equal(out.clock,660);
  console.log('PASS admitted Identify ritual, stable approval after cold progress, no early finding or debit');
}
function immediate(){
const {plans,handlers}=admit(lib,geometry,[{id,offers:()=>[{target:'Visitor',targets:['guardian'],
  proof:{fighting:{guardian:false}}}]}]);
const menu=options({library:lib,plans,inventory}),engine=create(lib,u=>({...view(u),id:'room'}),handlers);
assert.equal(inventory.routes(s,'identify').length,0); // ritual-only, outside the field
assert.equal(inventory.routes({...s,context:'field'},'identify')[0].mode,'ritual');
assert.deepEqual(inventory.routes({...s,turn:{...s.turn,active:'ally'}},id),[]);
const candidates=menu.candidates(s);
assert.equal(candidates.length,1);
const q=candidates[0].choice;
assert.throws(()=>inventory.project({...s,sceneStamp:'new-scene'},q));
assert.throws(()=>inventory.project(s,{...q,provider:'class-other'}));
const staged=inventory.project(s,q),quote=engine.quote(staged,q);
const paid=engine.commit(staged,q,quote,null,()=>1);
const out=inventory.pay(staged,paid,q,()=>assert.fail(),s),receipt=out.spellLedger;
assert.equal(out.casters.hero.pools['slot-1'].remaining,1);
assert.equal(receipt.balances.hero.serial,history.balances.hero.serial+1);
assert.deepEqual(receipt.balances.ally,history.balances.ally);
assert.throws(()=>inventory.project(out,q));
console.log('PASS wizard / cleric access, field-only ritual, admission, one named charge and changed grants refused');
}
if(require.main===module){
  if(!process.argv.includes('--ritual'))immediate();
  ritual();
}
