'use strict';
const {site,summons,commit,assert,sha}=require('./dm-spell-ceremony.cjs');
const h=require('../campaign/spell-levels/4/conjure-minor-elementals.cjs');
const f=summons(site(h,'hero',7)),{s,q,a,actor}=f;
a.ruling='rank-proposal';
assert.throws(()=>f.engine.quote(s,q));
s.conjurationRulings={[h.id]:{reviewed:true,edition:s.casters[actor].edition,
  spell:h.id,rank:7,rule:'printed-thresholds',receipt:a.ruling}};
const out=commit(f);
assert.equal(out.conjurations[0].members.length,a.group);
assert.equal(out.conjurations[0].rank,7);
assert.equal(out.casters[actor].pools['slot-7'].remaining,s.casters[actor].pools['slot-7'].remaining-1);
s.conjurationRulings[h.id].receipt='new-decision';assert.throws(()=>f.engine.quote(s,q));
console.log(JSON.stringify({id:h.id,outputs:[{actor,rank:7,context:s.context,digest:sha(out)}]}));
