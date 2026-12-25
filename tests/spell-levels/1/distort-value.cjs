'use strict';
const h=require('../../../campaign/spell-levels/1/distort-value.cjs');
const {site,commit,assert,cold,sha,view,point}=require('../../dm-spell-ceremony.cjs');
const f=site(h,'ally',7),{s,q,a,actor,other}=f;
Object.assign(a,{item:'relic',identified:true,change:'lower',touch:true});
s.appraisals={relic:{kind:'object',verified:true,id:'relic',present:true,copper:123,at:point(1),
  inches:[12,84,6],place:'room'}};
const out=commit(f);
assert.equal(out.clock-s.clock,60);
assert.equal(out.casters[actor].pools['slot-7'].remaining,s.casters[actor].pools['slot-7'].remaining-1);
const e={actor:other,stamp:s.sceneStamp,revision:out.revision,reviewed:true,canInspect:true,
  instance:out.revision,item:a.item,skill:'investigation',ability:'int',mod:4,ordinary:true,serial:1};
assert.deepEqual(h.estimate(out,e),{numerator:123,denominator:2});
const seen=h.examine(out,e,n=>{assert.equal(n,20);return 20});
assert.equal(h.estimate(seen,{...e,revision:seen.revision}).denominator,1);
assert.equal(h.estimate(seen,{...e,revision:seen.revision,actor}).denominator,2);
assert.equal(seen.appraisals.relic.copper,123);
s.appraisals.relic.inches[1]=85;assert.throws(()=>f.engine.quote(s,q));
console.log(JSON.stringify({id:h.id,outputs:[{actor,rank:q.rank,context:s.context,digest:sha(out)}]}));
