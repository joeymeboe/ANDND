'use strict';
const assert=require('node:assert/strict');
const {fixture,host,cold,noRoll,advance,scene}=require('./feign-death.cjs');
const {create}=host('spell-decision');
const {library}=require('../../spell-engine/pilot.cjs');
const rule=host('spell-levels/3/motivational-speech');
const {damage}=host('spell-engine/attacks');
const step=(engine,s,n,stop=false)=>engine.progress(s,s.revision,n,stop,noRoll);
let n=0,ref;
for(const actor of ['hero','ally'])for(const rank of [3,4,5,6,7]){
  const f=fixture(rule,actor,rank),{q,engine,state,other}=f;
  ref=f.ref;
  state.casters[actor].components.freeHands=0;
  const copy=cold(state),approval=engine.quote(state,q);
  assert.equal(approval.seconds,60);
  assert.deepEqual(state,copy);
  const pending=engine.commit(state,q,approval,null,noRoll);
  const mid=step(engine,pending,59),aborted=step(engine,mid,0,true);
  assert.deepEqual(aborted.casters,state.casters);assert.deepEqual(aborted.effects,[]);
  assert.deepEqual(mid.effects,[]);assert.deepEqual(mid.casters,state.casters);
  const out=step(engine,cold(mid),1);
  assert.deepEqual(out,step(engine,mid,1));
  assert.throws(()=>step(engine,out,1));
  const expected=cold(state.casters);expected[actor].pools['slot-'+rank].remaining--;
  assert.deepEqual(out.casters,expected);
  assert.equal(out.units[other].temp,(rank-2)*5);
  assert(rule.advantage(out,other,'wis'));assert(!rule.advantage(out,other,'int'));
  assert.equal(out.effects[0].until,3660);assert.equal(out.effects[0].concentration,false);
  rule.hit(out,other);rule.hit(out,other);
  assert(rule.attack(out,other));assert(!rule.attack(out,other));
  const expired=cold(out);
  advance(expired,3600);rule.sync(expired);
  assert.equal(expired.units[other].temp,0);
  assert(!rule.advantage(expired,other,'wis'));
  if(rank===3){
    for(const diff of [{decision:'anything'},{targets:[other,other]},{targets:[]}]){
      assert.throws(()=>engine.quote(state,{...q,...diff}));
    }
    const stale=cold(mid);stale.audible[actor][other]=false;
    assert.throws(()=>step(engine,stale,1));
    const deaf=cold(state);deaf.units[other].conditions.push({id:'ears',kind:'deafened'});
    assert.throws(()=>engine.quote(deaf,q));
    for(const mode of ['room','board']){
      const combat=fixture(rule,actor,rank,mode);
      assert.throws(()=>combat.engine.quote(combat.state,combat.q));
    }
  }
  n++;
}
const {state:s,q,other}=fixture(rule);
const targets=[other,'guardian','third','fourth','fifth','sixth'];
for(const [i,key] of targets.entries()){
  s.units[key]={...cold(s.units[other]),position:{q:i+3,r:5,z:0},unseen:true};
  s.audible.hero[key]=true;
}
const engine=create(library,scene,[rule]);
assert.throws(()=>engine.quote(s,{...q,targets}));
q.targets=targets.slice(0,5);
s.units.fourth.temp=7;s.units.fifth.temp=3;
assert.throws(()=>engine.quote(s,q));
s.speechChoice={fourth:'keep',fifth:'take'};
const pending=engine.commit(s,q,engine.quote(s,q),null,noRoll);
const group=step(engine,pending,60);
assert.deepEqual(group.effects.map(e=>e.target),[other,'guardian','third','fifth']);
assert.equal(group.units.fourth.temp,7);assert.equal(group.units.fifth.temp,5);
assert(!rule.advantage(group,'fourth','wis'));
const masked=rule.active(group,other);
masked.suppressed=true;rule.sync(group);rule.sync(group);
assert.equal(group.units[other].temp,0);assert(!rule.advantage(group,other,'wis'));
masked.suppressed=false;rule.sync(group);
assert.equal(group.units[other].temp,5);
for(const sum of [1,4]){
  damage(group,{id:other},{type:'fire',sum},{},noRoll);
  rule.hit(group,other);rule.sync(group);
  assert.equal(rule.advantage(group,other,'wis'),sum===1);
}
assert(!rule.attack(group,other));assert(rule.advantage(group,'guardian','wis'));
rule.replace(group,'guardian');group.units.guardian.temp=5;
advance(group,3600);rule.sync(group);
assert.deepEqual(targets.map(k=>group.units[k].temp??0),[0,5,0,7,0,0]);
console.log('PASS',rule.id,ref,n,'field casts, interruption, hearing, temporary HP conflicts and independent depletion.');
