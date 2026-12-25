'use strict';
// Immutable joins of the prior evidence only. A sampled origin is never a
// casting permission. Preserve the approval and alias decisions from r8.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const inputs={};
function pinned(file,hash){
  const b=fs.readFileSync(path.resolve(__dirname,'../evidence/production/spells',file));
  assert.equal(sha(b),hash,file);
  inputs[file]=hash;
  return JSON.parse(b);
}
const prior=pinned('2.8/r24/eligibility.json','5c4e488c46b28971a3a3a075ef24dce99b3077f0e7672447314b7e91f5c689b5');
const byID=new Map(prior.origins.map(o=>[o.id,o]));
const source=fs.readFileSync(require.resolve('../campaign/dm-spell-grants.json'));
assert.equal(sha(source),prior.grants);
assert.deepEqual([...byID.keys()].sort(),JSON.parse(source).groups.map(t=>t.id).sort());
const updates=[];
for(const [file,hash,count] of [
  ['25/results','a139a75dc35e42f84e2f2070dcc59c0657b0d891fb23bb8010c6d96f577b9351',2],
  ['28/grants','d649a5f0be6b95a02e4f9385b61a0b81f84e27ca34cdc6600be40f247da0f4c5',7],
  ['29/results','86d822e79dcb877ec3fad5b653ff34058ad68100b19891e9b8f60500f9021598',12],
  ['30/marks','f97c128dc7b651c525c5ede3b388dc794f937440cb707fe3f529c4bbf693ba81',13],
  ['32/choices','2d20d4b5fdfcda3f26bd8226f726fb748e78964527700e1587a9e9264db316ac',14],
  ['35/paths','884833412398f2d8bf92794cbb95f7abea5acb30b2af3a67af254a06b6f030de',7]
]){
  const ref='2.6/r'+file+'.json',r=pinned(ref,hash);
  assert.equal(r.edition,prior.edition);
  const rows=file==='25/results'?r.casts:r.rows;
  const key=row=>file==='25/results'?row.origin:row.group;
  const ids=[...new Set(rows.map(key))].sort();
  assert.equal(ids.length,count);
  if(r.groups!==undefined)assert.equal(count,r.groups);
  for(const id of ids){
    const row=byID.get(id);
    assert.equal(row?.status,'no-sample',id);
    const seats=[...new Set(rows.filter(v=>key(v)===id).map(v=>v.actor))].sort();
    assert.deepEqual(seats,['ally','hero'],id);
    row.status='sampled';
    row.records.push(ref);
  }
  updates.push({ref,ids});
}
const origins=[...byID.values()];
function frequencies(rows,key){
  const result={};
  for(const row of rows)result[row[key]]=(result[row[key]]||0)+1;
  return result;
}
const totalsByOrigin=frequencies(origins,'status');
assert.deepEqual(totalsByOrigin,{sampled:248,'no-sample':29,held:370,alias:2});
const open=origins.filter(o=>o.status==='no-sample');
console.log(JSON.stringify({revision:43,edition:prior.edition,grants:prior.grants,
  totalsByOrigin,missing:frequencies(open,'class'),remaining:open.map(o=>o.id),
  inputs,updates,origins},null,2));
