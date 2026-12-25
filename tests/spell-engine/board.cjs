// Independent ledger from World, actual level-zero handler from Integration.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const {library}=require('./pilot.cjs');
const T=require('../../game/spell-timing.js');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const {load,present}=require('../spell-world/pilot.cjs');
const expected=require('../spell-world/fire-bolt.json');
const bolt=require('../../campaign/spell-levels/0/fire-bolt.cjs');
const handlers=[bolt];
const deny=()=>assert.fail('unexpected draw');
function request(s){
  return {actor:s.turn.active,revision:s.revision,schema:1,id:bolt.id,provider:'class',rank:0,
    mode:'cantrip',targets:['guardian'],trigger:null};
}
function action(engine,state,choice){
  return {kind:'confirm',quote:engine.quote(state,choice),choice,replace:null};
}
function run(scene,s,vector){
  const engine=create(library,scene,handlers);
  const choice=request(s),start=structuredClone(s);
  const command=action(engine,s,choice);
  assert.equal(command.quote.pool,null);
  assert.deepEqual(s,start);
  const replay=segment(library,scene,s,handlers);
  const queue=vector.draws.slice();
  const out=replay.append(replay.begin(),command,sides=>{
    const [die,value]=queue.shift();
    assert.equal(die,sides);
    return value;
  });
  assert.equal(queue.length,0);
  assert.deepEqual(out.state,replay.restore(JSON.parse(JSON.stringify(out))));
  assert.deepEqual(out.state.casters,s.casters);
  assert.equal(out.state.turn.actions,0);
  assert.equal(out.state.units.guardian.hp,vector.hp);
  const attack=out.state.last.events[0].attack;
  assert.equal(attack.dc,expected.ac+vector.cover);
  assert.equal(attack.total,vector.total);
  assert.equal(attack.passes,vector.hit);
  assert.deepEqual(out.state.last.rolls.map(r=>[r.sides,r.value]),vector.draws);
  assert.throws(()=>replay.append(out,command,deny),/stale/);
  assert.deepEqual(s,start);
  return out.state;
}
for(const actor of ['hero','ally']){
  test(actor+' · observer-safe offers, independent misses, hits, threshold, critical, replay',()=>{
    assert.deepEqual(present(load(actor)),present(load(actor,'board',false)));
    for(const vector of expected.cases){
      const {state:s,scene,other}=load(actor,'board',vector.concealed);
      s.turn=T.next(s.turn,other);
      run(scene,s,vector);
    }
  });
  test(actor+' · Bless adds a die once, a simultaneous cantrip leaves the other caster focused',()=>{
    const {state,scene,choice,engine,other}=load(actor);
    const q=engine.quote(state,choice);
    const next=engine.commit(state,choice,q,null,deny);
    next.turn=T.next(next.turn,other);
    const after=run(scene,next,{draws:[[20,9],[4,2],[10,5]],hit:true,hp:10,total:16,cover:2});
    assert.equal(after.casters[actor].pools['slot-1'].remaining,1);
    assert.deepEqual(after.effects,next.effects);
    assert.deepEqual(after.effects.map(e=>[e.caster,e.target,e.instance]),[[actor,actor,2],[actor,other,2]]);
    const changed=structuredClone(next);
    changed.units.guardian.position={q:2,r:2,z:0};
    const shooter=create(library,scene,handlers);
    const cmd=action(shooter,next,request(next));
    assert.throws(()=>shooter.commit(changed,cmd.choice,cmd.quote,null,deny),/confirmation changed/);
  });
}
