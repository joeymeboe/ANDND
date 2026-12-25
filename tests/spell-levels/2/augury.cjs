'use strict';
const {assert,add}=require('../../dm-spell-ceremony.cjs');
const {fixture,paid}=require('./locate-object.cjs');
const h=require('../../../campaign/spell-levels/2/augury.cjs');
const f=fixture(h,'ally'),{s,q,a,actor,engine}=f;
add(f,'divination-tokens',2500);
s.oracles={ally:{count:{augury:1},audiences:[],readings:[]}};
Object.assign(a,{courseReviewed:true,course:'open-door',startsInSeconds:1801,
  answer:{witness:actor,key:'open-door',permitted:true,words:'Weal'}});
assert.throws(()=>engine.quote(s,q));
a.startsInSeconds=1800;
const n=paid(f,sides=>sides===100?25:2,a.course);
assert.deepEqual(n.casters.ally.components,s.casters.ally.components);
assert.equal(n.clock,s.clock+60);
assert.deepEqual(n.last.rolls,[]);
assert.deepEqual(n.witnesses,{ally:['Woe']});
assert.deepEqual(n.oracles.ally.readings[0].rolls,[{sides:100,value:25},{sides:4,value:2}]);
const reset=h.recover(n,{actor,revision:n.revision,stamp:s.sceneStamp,kind:'long-rest',
  authorized:true,completed:true,target:actor,serial:1});
assert.deepEqual(reset.oracles.ally.count,{});
console.log('Augury · spent after one minute, retained tokens, private repeat and long rest.');
