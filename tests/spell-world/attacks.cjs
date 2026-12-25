'use strict';
const assert=require('node:assert/strict');
const R=require('../../campaign/spell-engine/rolls.cjs');
const {checks,damage}=require('./expected-rolls.json'),bolt=require('./fire-bolt.json');
const {load}=require('./pilot.cjs'),{library}=require('../spell-engine/pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const T=require('../../game/spell-timing.js'),handlers=[require('../../campaign/spell-levels/0/fire-bolt.cjs')];
for(const c of checks){
  let i=0;
  const actual=R.resolve(c,n=>{assert.equal(n,20);return c.die[i++]});
  for(const k of ['passes','kept','total','crit','die'])if(k in c)assert.deepEqual(actual[k],c[k],c.id);
  assert.equal(i,c.die.length);
}
function apply(t,rolls){
  const result=R.damage({...t,maxHp:t.max||Math.max(1,t.hp)},rolls,{savedHalf:t.savedHalf,crit:t.critical});
  if('afterFailures' in t)assert.equal(result.failures+t.failures,t.afterFailures);
  if('parts' in t)assert.deepEqual(result.entries.map(e=>e.value),t.parts);
  for(const k of ['damage','afterHP','afterTemp'])if(k in t)assert.equal(result[k],t[k]);
}
for(const x of damage){
  if(x.rolls){
    const shared=x.rolls.map(r=>{
      const a=[...r.dice],d=R.dice(()=>a.shift(),r.sides,r.dice.length);
      assert.equal(d.sum,r.sum);return {type:r.type,sum:d.sum};
    });
    for(const t of x.targets??[x])apply(t,shared);
  }else if(x.id==='critical'){
    const dice=x.dice.slice();assert.equal(R.dice(()=>dice.shift(),x.sides,x.baseDice,x.flat,true).sum,x.damage);
    apply(x,[{type:'fire',sum:x.damage}]);
  }else if(x.id==='separate'){
    let hp=x.hp;
    for(const [i,draws] of x.dice.entries()){
      const d=draws.slice(),sum=x.attackOrder[i]==='hit'?R.dice(()=>d.shift(),x.sides,2).sum:0;
      assert.equal(sum,x.parts[i]);assert.equal(d.length,0);hp=R.damage({hp,maxHp:x.hp},[{sum,type:'fire'}]).afterHP;
    }
    assert.equal(hp,x.afterHP);
  }else if(x.id==='cap-healing'){
    const unit={...x,maxHp:x.max};assert.equal(R.heal(unit,x.dice[0]+x.flat),x.healed);
    assert.equal(unit.hp,x.afterHP);assert.equal(unit.temp,x.afterTemp);
  }else apply(x,[{type:'fire',sum:x.damage}]);
}
for(const seat of ['hero','ally'])for(const c of bolt.cases){
  const {state,other:actor,scene}=load(seat,'board',c.concealed);
  state.turn=T.start(actor);
  const engine=create(library,scene,handlers),journal=segment(library,scene,state,handlers);
  const choice={schema:1,revision:1,actor,id:'fire-bolt',mode:'cantrip',provider:'class',rank:0,targets:['guardian'],trigger:null};
  const quote=engine.quote(state,choice),cmd={kind:'confirm',choice,quote,replace:null};
  const next=journal.append(journal.begin(),cmd,(n,i)=>{assert.equal(c.draws[i][0],n);return c.draws[i][1]});
  assert.deepEqual(next.events[0].rolls,c.draws.map(([sides,value])=>({sides,value})));
  assert.equal(next.state.units.guardian.hp,c.hp);
  assert.equal(next.state.last.events[0].attack.total,c.total);
  assert.equal(next.state.last.events[0].attack.dc,bolt.ac+c.cover);
  assert.equal(next.state.turn.actions,0);assert.deepEqual(next.state.casters,state.casters);
  assert.deepEqual(journal.restore(JSON.parse(JSON.stringify(next))),next.state);
  assert.throws(()=>journal.append(next,cmd,()=>assert.fail('duplicate roll')),/stale/);
  const moved=structuredClone(state);moved.units.guardian.position={q:2,r:1,z:0};
  assert.throws(()=>engine.commit(moved,choice,quote,null,()=>assert.fail('unexpected roll')),/confirmation changed/);
  assert.deepEqual(moved.casters,state.casters);
}
console.log('PASS 11 roll and 7 effect ledgers. Fire Bolt in both seats, 10 measured casts, exact roll order, threshold, cover, critical, replay, stale and duplicate rejection.');
