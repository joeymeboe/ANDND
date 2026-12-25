'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture,batch,cold,confirm,noRoll,denied}=require('./water-walk.cjs');
const rule=require('../../../campaign/spell-levels/3/dispel-magic.cjs');
const counter=require('../../../campaign/spell-levels/3/counterspell.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
function link(target,spell,rank,instance,extra={}){
  return {spell,target,caster:'guardian',rank,instance,concentration:false,start:0,until:600,...extra};
}
function run(){
  const records=batch(rule,({q,other,proof,state})=>{
    proof.standard=true;
    state.effects=[link(other,'water-breathing',q.rank,1),link(q.actor,'water-breathing',q.rank,1)];
  },({q},s)=>{
    eq(s.lastDispel.results.map(r=>[r.dc,r.ended]),[[null,true]]);
    eq(s.effects.map(e=>e.target),[q.actor]);
  });
  for(const actor of ['hero','ally']){
    const f=fixture(rule,actor,3,'room',{standard:true}),{state:s,other:t,q}=f;
    const a=link(t,'death-ward',4,11);
    s.effects=[link(t,'water-breathing',3,10),a,cold(a),link(t,'regenerate',7,12),
      link(t,'hold-monster',5,13,{suppressed:true}),link(t,'bless',1,14,{until:0})];
    // A 13 against DC 14 fails. A 17 against DC 17 succeeds.
    const out=confirm(f,(sides,i)=>{eq(sides,20);return [9,13][i]});
    eq(out.lastDispel.results.map(r=>[r.dc,r.ended]),[[null,true],[14,false],[17,true]]);
    eq(out.last.rolls.map(r=>r.value),[9,13]);
    eq(out.effects.map(e=>e.instance),[11,11,13,14]);
    denied(f,[s=>s.casters[actor].grants=[],s=>s.effects[1].rank=5,s=>s.effects[3].spell='unreviewed',
      s=>s.units[t].hidden=true,s=>s.effects=[],s=>s.units[t].kind='object']);
    const old=f.engine.quote(s,q);f.proof.standard=false;
    assert.throws(()=>f.engine.commit(s,q,old,null,noRoll));
    const g=fixture(rule,actor,4,'field',{standard:true}),before=g.state;
    before.effects=[link(t,'regenerate',7,31)];
    before.casters[t]=cold(earned(t,'counterspell').caster);
    before.casters[t].components={...before.casters[actor].components,items:[]};
    before.counterOffers={[t]:[actor]};
    const reader=create(library,g.view,[g.handler,counter]);
    const held=reader.commit(before,g.q,reader.quote(before,g.q),null,noRoll);
    eq(held.effects,before.effects);
    const choices=reader.offers(held),low=choices.find(o=>o.approval?.rank===3);
    const high=choices.find(o=>o.approval?.rank===4);
    const stopped=reader.respond(cold(held),high,noRoll);
    assert(stopped.last.countered);eq(stopped.effects,before.effects);assert(!stopped.lastDispel);
    const tape=(sides,i)=>{eq(sides,20);return [1,13][i]};
    const dispelled=reader.respond(cold(held),low,tape);
    eq(dispelled,reader.respond(held,low,tape));eq(dispelled.effects,[]);
    eq(dispelled.last.rolls.map(r=>r.value),[1,13]);eq(dispelled.lastDispel.rolls.map(r=>r.value),[13]);
    eq(dispelled.casters[actor].pools['slot-4'].remaining,before.casters[actor].pools['slot-4'].remaining-1);
    assert.throws(()=>reader.respond(dispelled,low,tape));
  }
  return {id:rule.id,records,perSeat:{checked:[{dc:14,total:13,ended:false},{dc:17,total:17,ended:true}],
    counterRolls:[1,13],automaticCounterConsumesChecks:0}};
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
