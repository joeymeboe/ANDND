'use strict';
const assert=require('node:assert/strict'),G=require(require('node:path').resolve('campaign/unified-combat.cjs')).ActionEconomy;
for(const kind of ['ability','spell','item']){
 const row=G.issue(kind,'ally',3,['attack','dash']);
 const counts=()=>G.counts('ally',3,true,false,1,[row]);
 assert.deepEqual(counts(),{v:1,action:1,bonus:0,attacks:1,granted:1});
 for(const args of [['hero',3,'dash'],['ally',2,'dash'],['ally',4,'dash'],['ally',3,'spell'],['ally',3,'disengage']])
  assert.throws(()=>G.spend(row,...args));
 G.spend(row,'ally',3,'attack');
 assert.deepEqual(counts(),{v:1,action:1,bonus:0,attacks:1,granted:0});
 assert.throws(()=>G.spend(row,'ally',3,'attack'));
}
assert.throws(()=>G.issue('item','hero',1,['spell']));
assert.throws(()=>G.issue('ability','hero',1,['attack','attack']));
assert.equal(G.counts('hero',2,false,true,0,[]).granted,0);
console.log('PASS three sources (item contract only), owner, timing, denial, debit, duplicate');
