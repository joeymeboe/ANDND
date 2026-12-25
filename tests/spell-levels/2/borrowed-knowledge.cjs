'use strict';
const assert=require('node:assert/strict');
const {ready,cast,cold,suppress,Links}=require('./darkvision.cjs');
const h=require('../../../campaign/spell-levels/2/borrowed-knowledge.cjs');
const {abilityCheck}=require('../../../campaign/spell-support.cjs');
const f=ready(h),{s,q,engine}=f;
s.casters.hero.components.items[0].type='book';
s.units.hero.profile={proficiency:5,skills:{Arcana:4},trained:['History'],expertise:[]};
// The prior grant must be retired at payment, without ending unrelated effects.
s.effects.push({spell:h.id,caster:'hero',target:'hero',skill:'Nature',instance:1,
  start:0,until:3600,rank:2,concentration:false});
q.decision='Arcana';
assert.equal(h.choices(s,'hero').length,16);
assert.throws(()=>engine.quote(s,{...q,decision:'History'}));
assert.throws(()=>engine.quote(s,{...q,decision:'Nature'}));
assert.throws(()=>engine.quote(s,{...q,decision:'book'}));
const short=cold(s);short.casters.hero.components.items[0].copper=2499;
assert.throws(()=>engine.quote(short,q));
const n=cast(f);
assert.equal(n.effects.length,1);
assert(!h.proficient(n,'hero','Nature'));
assert(h.proficient(n,'hero','Arcana'));
assert.deepEqual(n.units.hero.profile,s.units.hero.profile);
const check=state=>abilityCheck(state,'hero',{ability:'int',dc:19,
  mod:state.units.hero.profile.skills.Arcana+h.bonus(state,'hero','Arcana')},d=>{assert.equal(d,20);return 10});
assert.equal(check(n).total,19);
assert.equal(check(suppress(n)).total,14);
assert.equal(check(Links.advance(n,3600)).total,14);
const trained=cold(n);trained.units.hero.profile.trained.push('Arcana');
assert.equal(h.bonus(trained,'hero','Arcana'),0);
const bard=cold(n);bard.units.hero.profile.jack=true;
assert.equal(h.bonus(bard,'hero','Arcana'),3);
console.log('Borrowed Knowledge · Wizard paid replay, retained 25 gp book, prior skill retired, check 19 vs 14, no doubling');
