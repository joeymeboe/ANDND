'use strict';
// Boundary checks only. Run the inventory compiler separately when its
// reviewed rule inputs change. These checks do not rebuild the catalog.
const assert=require('node:assert/strict');
const {keyed}=require('../campaign/magic-spells-build.cjs');
const {lookup,select}=require('../campaign/magic-spells.cjs');
const {project}=require('../campaign/magic-session.cjs');
const source={id:'ray-of-frost'};
assert.throws(()=>keyed([source,source],'spell'),/Duplicate/);
assert.equal(lookup('unknown-spell'),null);
assert.equal(lookup('__proto__'),null);
assert.equal(select('chromatic-orb',{element:'radiant'}),null);
assert.equal(select('chromatic-orb',{mode:'fire',element:'cold'}),null);
assert.equal(select('fire-bolt',{phase:'preview'}),null);
assert.equal(select('glyph-of-warding',{mode:'hidden'}),null);
assert.equal(lookup('detect-magic'),null);
assert.equal(lookup('message'),null);
// An ongoing owner-only Poker effect was added after the ability review.
// Use a minimal trusted shape. No journal, tactical roll or play instance.
const view={stamp:'2'.repeat(64),actor:'hero'};
const unit={pokerTime:{mode:'haste'}};
const play={actor:'hero',fight:{board:{units:{hero:unit,ally:{}}}}};
const p=project(view,play);
assert.equal(p.active.length,1);assert.equal(p.events.length,0);
assert.equal(p.active[0].phase,'hold');
const {kind,material}=p.active[0];
assert.deepEqual({kind,material},lookup('haste'));
assert.equal(project({...view,actor:'ally'},{...play,actor:'ally'}),null);
unit.pokerTime.mode='slow';
assert.equal(project(view,play),null);
console.log('PASS duplicate, unknown, conflicting element, unseen, private and owner-only status checks');
