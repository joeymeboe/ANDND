'use strict';
// 2014 PHB 66, 246, 248, 272. Synthetic creator sheets, not persisted.
// Pass hero or ally. Both have two slots. Only the learned cantrip and
// prepared 1st-level spell differ between the permitted and refused pair.
const assert=require('node:assert/strict');
const lib=require('./spell-source-join.cjs');
const C=require('../campaign/game-runtime.cjs').Characters;
const A=require('../campaign/spell-access.cjs');
const revision='pilot-access-r3';
function example(actor,allowed){
  assert(['hero','ally'].includes(actor)&&typeof allowed==='boolean');
  const draft=C.creator2.defaults('druid');
  draft.picks['class-cantrips']=['guidance',allowed?'resistance':'produce-flame'];
  draft.picks['class-prepared'][0]=allowed?'goodberry':'entangle';
  const sheet=C.creator2.review(draft,actor).actor;
  const profile=A.fromSheet(lib,C,sheet);
  const request=id=>({schema:1,actor,id,rank:lib.lookup(id).level,mode:lib.lookup(id).level?'slot':'cantrip',
    provider:'class',targets:[actor],revision:1,trigger:null});
  return {sheet,profile,requests:['guidance','resistance','goodberry'].map(request)};
}
function verify(){
  for(const seat of ['hero','ally'])for(const yes of [true,false]){
    const {sheet,profile:p,requests}=example(seat,yes);
    const before=JSON.stringify({sheet,p});
    assert.equal(p.pools['slot-1'].remaining,2);
    assert(p.lists.learned.includes('goodberry'));
    for(const q of requests){
      assert(lib.lookup(q.id).classes.includes('druid'));
      const grants=A.funding(p,q.id);
      if(q.id==='guidance'||yes){
        assert.equal(grants.length,1);
        assert.equal(grants[0].stat,'wis');
        assert.equal(grants[0].rank,q.rank);
        assert.equal(A.spend(p,q).pools['slot-1'].remaining,2-q.rank);
      }else{
        assert.deepEqual(grants,[]);
        assert.throws(()=>A.spend(p,q),/no eligible payment/);
      }
    }
    assert.deepEqual(JSON.stringify({sheet,p}),before);
  }
  console.log(revision,lib.edition,'2 seats, 8 funded, 4 refused, inputs unchanged');
}
module.exports={example,revision,edition:lib.edition};
if(require.main===module)verify();
