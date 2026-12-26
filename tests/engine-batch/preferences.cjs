'use strict';
const assert = require('node:assert/strict');
const rules = require('../../game/optional-rules.js');
const {build} = require('../../campaign/engine-batch/preferences.cjs');
const result = build();
const {rows,summary} = JSON.parse(JSON.stringify(result));
assert.deepEqual(build(),{rows,summary});
assert.equal(new Set(rows.map(r => r.id)).size,rows.length);
assert.equal(summary.disabledEffects,rules.catalog.length);
assert.equal(rows.length,1+summary.singles+summary.pairwise);
assert.deepEqual(rows[0].data.selection,rules.defaults());
for (const {data,issues,state} of rows) {
  assert.equal(state,'ready');
  assert.deepEqual(issues,[]);
  assert.deepEqual(rules.normalize(data.selection),data.selection);
  assert(rules.equal({...rules.defaults(),values:data.values},data.selection));
}
const choices = item => item.choices?.map(c => c.value) ?? [false,true];
let covered = 0;
for (const [i,left] of rules.catalog.entries()) {
  for (const a of choices(left)) {
    if (a !== left.default) assert(rows.some(r => r.group === 'single' &&
      rules.equal(r.data.selection,{...rules.defaults(),values:{[left.key]:a}})));
    for (const right of rules.catalog.slice(i+1)) for (const b of choices(right)) {
      assert(rows.some(({data:{selection:{values}}}) =>
        (values[left.key] ?? left.default) === a && (values[right.key] ?? right.default) === b));
      covered++;
    }
  }
}
assert.equal(covered,336);
assert.equal(summary.coveredPairs,covered);
assert.equal(summary.totalPairs,covered);
console.log('Preference previews passed',summary);
