'use strict';
const test=require('node:test');
const {example,assert,p,scene,follow,next}=require('./spiritual-weapon.cjs');
const h=require('../../../campaign/spell-levels/2/flame-blade.cjs');
test('Flame Blade · bonus summon, action hit and extinguished light on release',()=>{
  const {cast,actor,other,report}=example(h,'ally',6,({a,s,actor,other})=>{
    Object.assign(a,{hand:'left',handFree:true});
    s.casters[actor].components.items[0].type='sumac-leaf';s.units[other].position=p(1);
  },[]);
  const lit=(s,q)=>h.light(s,actor,scene(s),p(q));
  assert.equal(lit(cast,2),'bright');assert.equal(lit(cast,4),'dim');
  const hit=follow(h.strike,cast,'attack',{hand:'left',mode:'melee',target:other},n=>n===20?18:4);
  assert.equal(hit.units[other].hp,100);assert.equal(hit.turn.actions,0);
  const dropped=follow(h.drop,hit,'drop',{hand:'left'});
  assert.equal(lit(dropped,1),'none');assert(!dropped.effects[0].reservesHand);
  const fresh=follow(h.reform,next(dropped,actor),'reform',{hand:'right',handFree:true});
  assert.equal(lit(fresh,1),'bright');assert(!fresh.turn.bonus);report(fresh);
});
