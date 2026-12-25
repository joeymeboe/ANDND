'use strict';
// Reuse the frozen catalog, earned seats and inventory. No replay or rebuild.
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {coverage,refs}=require('../../campaign/spell-build/integration/knowledge-access.cjs');
function verify(){
  const bytes=readFileSync(join(__dirname,'../../evidence/production/spells/engine-v2/catalog.ndjson'));
  const sha=createHash('sha256').update(bytes).digest('hex');
  assert.equal(sha,'29fdcc7cc3614ebd67b709d31db14388ca4952780187c3009ed8a47d159cecc8');
  const result=coverage(bytes.toString().trimEnd().split('\n').map(s=>JSON.parse(s)));
  assert.equal(result.totals.earned,958);
  assert.equal(result.totals.ranks+result.totals.rituals,4116);
  assert.equal(result.totals.registered,416);
  assert.deepEqual(result.byLevel.map(x=>x.spells),[46,79,88,75,53,62,48,28]);
  assert.deepEqual(result.unresolved.recentRefusalOnly,['race-dmg-gnome-deep']);
  assert.throws(()=>refs('sample',[['a',0],['a',0]],['a/1','b/1']));
  assert.throws(()=>refs('sample',[['a',1]],['a/1']));
  assert.throws(()=>refs('sample',[['b',0]],['a/1']));
  return {catalog:'engine-v2',sha,...result};
}
if(require.main===module)console.log(JSON.stringify(verify()));
module.exports={verify};
