'use strict';
const assert=require('node:assert/strict');
const {fixture}=require('./arrivals.cjs');
const {reader,project}=require('../../campaign/spell-world/continuity.cjs');
const {transfer}=require('../../campaign/spell-world/transition.cjs');
const {hash,cold}=require('./knowledge.cjs');
const {point}=require('../dm-spell-instant.cjs');
const {build}=require('./boundary.cjs');
const mist=require('../../campaign/spell-levels/2/misty-step.cjs');
function test(actor){
  const {s,q,options,frame}=fixture(mist,actor);
  q.targets=[];q.decision=s.localChoice.token;
  Object.assign(s.localChoice,{kind:'destination',place:'room',position:point(6),landAllowed:true,arrivalReviewed:true});
  options.candidates=()=>[{choice:q,target:'Landing'}];
  const session=reader(options),initial=frame();
  const menu=(s,i)=>session.menu({state:s,revision:i},'room');
  function act(s,verb,i){
    const m=menu(s,i),row=m.actions.find(a=>a.verb===verb);
    assert(row);assert(!/opaque|localChoice|guardian|position/.test(JSON.stringify(m.actions)));
    return session.execute(s,m.resolve(m.stamp,row.id),()=>assert.fail());
  }
  assert.deepEqual(reader({...options,worldArrivals:false}).menu({state:initial,revision:0},'room').actions,[]);
  const held=act(initial,'ability',0);
  assert.deepEqual(act(held,'cancel',1),initial);
  const changed=cold(held);changed.localChoice.position=point(5);
  assert.throws(()=>act(changed,'confirm',1));
  const moved=act(held,'confirm',1);
  assert.deepEqual(moved,act(cold(held),'confirm',1));assert.equal(moved.turn.actions,1);assert(!moved.turn.bonus);
  assert.deepEqual(moved.encounter.units[actor].position,point(6));
  const tamper=cold(moved);
  tamper.encounter=cold(held.encounter);tamper.units[actor].position=point(5);
  assert.throws(()=>project(held,tamper,{kind:'cast'},options));
  const {initial:base,routes}=build(actor);
  for(const k of ['focusSave','steelWind','counterReview','pendingContacts'])
    assert.throws(()=>transfer({...base,[k]:{}},routes.start));
  return {actor,digest:hash(moved)};
}
console.log(JSON.stringify(['hero','ally'].map(test)));
