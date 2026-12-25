'use strict';
// A single broken join, independent of the compiler. The successful 479-row
// comparison belongs to the integration owner's timed build.
const assert=require('node:assert/strict');
const {audit}=require('../../campaign/spell-build/audit.cjs');
const row=(id,level,route)=>Object.freeze({id,level,route,world:{needs:[]}});
const sample=Object.freeze([
  row('acid-splash',0,'template'),
  row('acid-splash',0,'custom'),
  row('arcane-eye',3,'native'),
  row('dimension-door',4,'held'),
  row('mass-aquatic-transposition',0,'held'),
  row('bless',1,'constructor'),
  {id:'fireball',level:3,route:'native',world:{needs:null}}
]);
assert.throws(()=>audit(sample),error=>{
  assert.equal(error.code,'SPELL_CATALOG_JOIN');
  const {missingIds,duplicateIds,unknownIds,wrongLevels,invalidRows}=error.details;
  assert.equal(missingIds.length,479-5);
  assert(missingIds.includes('fly')&&!missingIds.includes('dimension-door'));
  assert.deepEqual(missingIds,[...new Set(missingIds)].sort());
  assert.deepEqual(duplicateIds,['acid-splash']);
  assert.deepEqual(unknownIds,['mass-aquatic-transposition']);
  assert.deepEqual(wrongLevels,[{id:'arcane-eye',index:2,expected:4}]);
  assert.deepEqual(invalidRows,[5,6]);
  return true;
});
console.log('PASS audit rejected missing, duplicate, custom-only, wrong-level, invalid route and malformed world rows');
