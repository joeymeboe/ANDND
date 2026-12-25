'use strict';
const assert=require('node:assert/strict');
const {example,edition}=require('../dm-spell-pilot.cjs');
const {pilot,library}=require('./pilot.cjs');
const A=require('../../campaign/spell-access.cjs');
const T=require('../../game/spell-timing.js');
assert.equal(library.edition,edition);
for(const actor of ['hero','ally'])for(const allowed of [false,true]){
  const {state,engine}=pilot(actor);
  const {profile,requests:[guidance,resistance,goodberry]}=example(actor,allowed);
  state.context='field';
  state.casters[actor]={...profile,components:{canSpeak:true,armorProficient:true,freeHands:1,
    focusTypes:['sprig'],items:[{id:'leaf',owner:actor,type:'sprig',quantity:1,held:true}]}};
  const before=structuredClone(state);
  const first=engine.quote(state,guidance);
  const focused=engine.commit(state,guidance,first,null);
  focused.turn=T.next(focused.turn,actor);
  const q={...resistance,revision:focused.revision};
  const saved=structuredClone(focused);
  if(allowed){
    const quote=engine.quote(focused,q);
    assert.equal(quote.ending,'guidance');
    assert.equal(quote.replace,2);
    assert.throws(()=>engine.commit(focused,q,quote,null));
    const next=engine.commit(focused,q,quote,quote.replace);
    assert.deepEqual(next.effects.map(e=>e.spell),['resistance']);
    assert.equal(next.casters[actor].pools['slot-1'].remaining,2);
    assert.equal(A.spend(profile,goodberry).pools['slot-1'].remaining,1);
  }else{
    assert.throws(()=>engine.quote(focused,q),/grant/);
    assert.throws(()=>A.spend(profile,goodberry),/eligible payment/);
  }
  assert.deepEqual(state,before);
  assert.deepEqual(focused,saved);
}
console.log('PASS pilot-access-r3 at quote and replacement on both seats, paid grant and denied grant');
