'use strict';
const test=require('node:test');
const {example,assert,p,follow,next}=require('./spiritual-weapon.cjs');
const h=require('../../../campaign/spell-levels/2/shadow-blade.cjs');
test('Shadow Blade · dim advantage, psychic damage, thrown form, then bonus resummon',()=>{
  const {cast,actor,other,report}=example(h,'hero',5,({a,s,actor,other})=>{
    Object.assign(a,{hand:'left',handFree:true});
    s.units[actor].mods={dex:3};s.units[other].position=p(3);
  },[]);
  assert(cast.effects[0].reservesHand&&!cast.turn.bonus);
  const dice=[2,17];
  const hit=follow(h.strike,cast,'attack',{hand:'left',mode:'thrown',target:other,ability:'dex',
    targetLight:'dim'},n=>n===20?dice.shift():3);
  assert.equal(hit.units[other].hp,105);assert(!hit.effects[0].reservesHand);
  assert.deepEqual(hit.lastAgent.events[0].attack.die,[2,17]);
  const reform=s=>follow(h.reform,s,'reform',{hand:'right',handFree:true});
  assert.throws(()=>reform(hit));const fresh=reform(next(hit,actor));
  assert(fresh.effects[0].reservesHand&&!fresh.turn.bonus);report(fresh);
});
