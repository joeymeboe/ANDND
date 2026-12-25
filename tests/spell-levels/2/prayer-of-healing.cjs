'use strict';
const assert=require('node:assert/strict');
const {ready,cold,none,scene}=require('./protection-from-poison.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const h=require('../../../campaign/spell-levels/2/prayer-of-healing.cjs');
function longCast({s,q,engine,handlers},seconds,draw=none){
  const quote=engine.quote(s,q),reader=segment(library,scene,s,handlers);
  const rec=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},none);
  assert.equal(rec.state.pending.remaining,seconds);
  assert.deepEqual(rec.state.casters,s.casters);
  assert.deepEqual(rec.state.units,s.units);
  const elapsed={kind:'elapsed',seconds,interrupt:false,revision:rec.state.revision};
  const saved=reader.append(cold(rec),elapsed,draw),n=reader.restore(cold(saved));
  assert.deepEqual(n,saved.state);assert.equal(n.clock,s.clock+seconds);
  if(q.mode==='ritual')assert.deepEqual(n.casters,s.casters);
  else assert.equal(n.casters[q.actor].pools[quote.pool].remaining,s.casters[q.actor].pools[quote.pool].remaining-1);
  return n;
}
if(require.main===module){
  const f=ready(h,3,null,'hero',['hero','ally','watcher']),{s,q,engine}=f;
  s.context='field';
  s.units.hero.hp=2;
  Object.assign(s.units.ally,{hp:0,maxHp:40,deathSaves:{success:1,failure:2}});
  Object.assign(s.units.watcher,{hp:4,type:'undead'});
  s.units.priest={...cold(s.units.hero),position:{q:4,r:0,z:0}};
  s.effects.push({spell:'beacon-of-hope',caster:'priest',target:'ally',instance:1,
    rank:3,concentration:true,start:s.clock+599,until:s.clock+659});
  const denied=cold(s);denied.blocked=1;
  assert.throws(()=>engine.quote(denied,q));
  const n=longCast(f,600,d=>{assert.equal(d,8);return 2});
  assert.deepEqual(n.last.rolls.map(v=>v.sides),[8,8,8]);
  assert.deepEqual(n.last.events.map(e=>e.restored??0),[10,28,0]);
  assert.equal(n.units.hero.hp,12);assert.equal(n.units.ally.hp,28);
  assert.equal(n.units.ally.deathSaves.failure,0);
  assert.equal(n.units.watcher.hp,4);assert(n.last.events[2].immune);
  console.log('Prayer of Healing · paid replay after 600 s, 3d8 + 4 shared, 10 and maximized 28, zero HP recovery and undead exclusion');
}
module.exports={longCast};
