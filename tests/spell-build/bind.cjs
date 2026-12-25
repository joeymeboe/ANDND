'use strict';
// Registration boundary only. Original spell outcomes have separate evidence.
const assert=require('node:assert/strict');
const library=require('../spell-source-join.cjs');
const {bind,describe}=require('../../campaign/spell-build/bind.cjs');
const {localRule}=require('../../campaign/spell-build/routes.cjs');
// A future source entry still needs approval even if this edition is complete.
const held={id:'unreviewed-fixture',level:1};
assert.equal(describe(held).route,'held');
assert.throws(()=>bind({...library,lookup:()=>held},[held.id]),/held/);
assert.throws(()=>bind(library,['firebolt']),/canonical ID/);
assert.throws(()=>bind(library,['fire-bolt','fire-bolt']),/reader selection/);
assert.throws(()=>bind(library,['sapping-sting']),/private lookup required/);
assert.throws(()=>bind({...library,edition:'wrong'},['fire-bolt']),/reader selection/);
assert.equal(localRule('aid').decision,false);
assert.equal(localRule('sapping-sting').decision,true);
assert.equal(localRule('fire-bolt'),undefined);
console.log('PASS held, alias, duplicate, missing lookup and wrong edition refused. Local decisions preserved.');
