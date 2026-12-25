'use strict';
const assert=require('node:assert/strict');
const {fixture}=require('./dm-spell-special.cjs'),{wizard,host}=require('./dm-spell-access.cjs');
const {pilot,scene,library:lib}=require('./spell-engine/pilot.cjs'),{caster}=require('./dm-spell-mage.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const X=require('../campaign/dm-spell-funding.cjs');
const stone=require('../campaign/spell-levels/4/stoneskin.cjs'),counter=require('../campaign/spell-levels/3/counterspell.cjs');
const compulsion=require('../campaign/spell-levels/4/compulsion.cjs');
const cold=x=>JSON.parse(JSON.stringify(x)),never=()=>assert.fail('unexpected payment roll');
function example(actor,isMonk){
  const group='optionalfeature-phb-'+(isMonk?'eternal-mountain-defense':'bewitching-whispers');
  const handler=isMonk?stone:compulsion;
  const {r}=fixture(actor,group),{state:s,other,choice}=pilot(actor);
  r.features.active=true;
  const base=host({[actor]:r,[other]:wizard(other)});
  const authority={...base,spellItems:[],spellAwards:[]};
  const route=X.query(lib,authority,actor,handler.id).routes.find(x=>x.kind==='feature');
  assert(route&&route.cost===(isMonk?5:1));
  s.sceneStamp='earshot';s.turnNo=1;
  Object.assign(s,{spellItems:[],spellAwards:[],counterOffers:{[other]:[actor]}});
  if(!isMonk){
    s.units.guardian.saves={wis:2};
    s.compulsionHearing={actor,revision:s.revision,stamp:s.sceneStamp,reviewed:true,heardBy:['guardian']};
  }
  s.casters[actor]={...X.project(lib,base,route),components:{items:[],freeHands:1,focusTypes:[],
    armorProficient:true,canSpeak:true}};
  s.casters[other]=caster(other,counter.id);
  const q={...choice,id:handler.id,rank:4,targets:[isMonk?actor:'guardian'],provider:group,mode:'use'};
  const engine=create(lib,scene,[counter,handler]);
  return {actor,handler,route,other,s,q,engine,authority};
}
function test(){
  const results=[];
  for(const actor of ['hero','ally'])for(const monk of [true,false]){
    const {handler,route,other,s,q,engine,authority:h}=example(actor,monk);
    const approval=engine.quote(s,q),pending=engine.commit(s,q,approval,null,never);
    assert(pending.interrupt);
    const before=cold(h),settled=X.settle(lib,h,route,s,pending,never);
    assert.deepEqual(settled,X.settle(lib,cold(h),cold(route),cold(s),cold(pending),never));
    assert.deepEqual(h,before);
    const {state,host:ledger}=settled;
    assert.equal(ledger.records[actor].features.serial,1);
    assert.deepEqual(ledger.records[other],h.records[other]);
    assert.deepEqual(ledger.balances[other],h.balances[other]);
    assert.deepEqual(state.casters[actor].pools,X.restore(lib,ledger,actor).pools);
    if(monk)assert.equal(ledger.records[actor].features.ki,12);
    else assert.equal(state.casters[actor].pools.pact.remaining,1);
    const offers=engine.offers(state);
    const halted=engine.respond(cold(state),offers.find(v=>v.approval?.rank===4),never);
    const success=engine.respond(cold(state),offers.find(v=>v.kind==='pass'),()=>1);
    assert(halted.last.countered);
    assert(!halted.effects.some(e=>e.spell===handler.id));
    assert(success.effects.some(e=>e.spell===handler.id));
    for(const end of [halted,success])assert.deepEqual(end.casters[actor],state.casters[actor]);
    const ask=base=>X.query(lib,base,actor,handler.id).routes.filter(o=>o.kind==='feature');
    assert.equal(ask(ledger).length,monk?1:0);
    const disabled=cold(h);disabled.records[actor].features.active=false;
    assert.equal(ask(disabled).length,0);
    const changed=cold(h);changed.records[actor].features.serial++;
    assert.throws(()=>X.settle(lib,changed,route,s,pending,never));
    assert.throws(()=>X.settle(lib,ledger,route,s,pending,never));
    const e={verified:true,serial:1,featureSerial:1,id:'morning',edition:lib.edition,actor,kind:'short',
      outcome:'complete',revision:ledger.revision,meditatedMinutes:29};
    const rest=X.recover(ledger,e);
    if(monk)assert.equal(rest.records[actor].features.ki,12);
    else{
      assert.equal(X.restore(lib,rest,actor).pools.pact.remaining,2);
      assert.equal(ask(rest).length,0);
    }
    const full={...e,kind:'long',id:'evening',featureSerial:2,serial:2,revision:rest.revision,meditatedMinutes:30};
    const recovered=X.recover(rest,full);
    assert.deepEqual(recovered,X.recover(cold(recovered),full));
    if(monk)assert.equal(recovered.records[actor].features.ki,17);
    assert.equal(ask(recovered).length,1);
    assert.throws(()=>X.recover(rest,{...full,featureSerial:1}));
    results.push({actor,id:q.id,price:settled.receipt,after:monk?12:1,short:monk?12:2,
      usesAfterShort:ask(rest).length,usesAfterLong:ask(recovered).length,paidOnCounter:halted.last.countered});
  }
  return results;
}
if(require.main===module)console.log(JSON.stringify(test()));
module.exports={example};
