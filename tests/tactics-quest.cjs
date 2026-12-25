'use strict';
// Test the actual local journal and command chain on a disposable store.
const assert=require('node:assert/strict');
const {fixture}=require('../tools/architecture_audit/code/journey53.cjs');
const f=fixture(undefined,true),dm=f.dm,head=dm.head(f.state),id=f.offers().find(a=>a.op==='follow').id;
f.choose('follow');f.choose('go');f.resume();
assert.throws(()=>dm.choose(f.state,{head,id}));
const copy=JSON.parse(JSON.stringify(f.state));
copy.play.sheets.hero.hp++;
assert.throws(()=>dm.restore(copy,dm.head(f.state)));
const cold=fixture(undefined,f.raw);
assert.equal(cold.dm.head(cold.state),dm.head(f.state));
assert.deepEqual(cold.state.play.sheets,f.state.play.sheets);
assert.deepEqual(cold.state.play.history,f.state.play.history);
console.log('Quest · cold local journal, stale phase, altered actor and exact history verified');
