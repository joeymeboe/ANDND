'use strict';
const assert=require('node:assert/strict');
const M=require('../campaign/dm-spell-background.cjs');
const L=require('../campaign/dm-spell-lists.cjs');
const lib=require('./spell-source-join.cjs');
const groups=require('../campaign/dm-spell-grants.json').groups.filter(r=>r.kind==='background');
const books=[...new Set(lib.entries.map(r=>r.source))];
let refs=0,rejected=0,low=0;
for(const actor of ['hero','ally'])for(const g of groups){
  const h={cls:'wizard',actor,level:13,books};
  const permission={edition:lib.edition,actor,revision:L.digest,group:g.id,sourceAllowed:true,earned:true};
  const ids=M.eligible(lib,h,permission);
  assert.deepEqual(ids,g.routes.flatMap(t=>t.spells).sort());
  refs+=ids.length;
  const base=L.view(lib,h),now=M.view(lib,h,permission);
  for(const id of ids)assert(now.lookup(id).classes.includes(h.cls));
  for(const r of base.entries)if(!ids.includes(r.id))assert.deepEqual(now.lookup(r.id),r);
  for(const level of [1,2,3,4,7,9]){
    const held=M.eligible(lib,{...h,level},permission);
    assert.deepEqual(held,ids.filter(id=>lib.lookup(id).level<=Math.ceil(level/2)));low++;
  }
  assert.deepEqual(M.eligible(lib,{...h,level:1,cls:'paladin'},permission),[]);
  assert.deepEqual(M.eligible(lib,{...h,cls:'warlock'},permission),ids);
  for(const [change,actorChange] of [[{actor:'wrong'}],[{revision:'previous'}],[{edition:'unknown'}],
    [{group:'class-wizard'}],[{sourceAllowed:false}],[{earned:false}],
    [{},{books:books.filter(k=>k!==g.source)}],[{},{cls:'fighter'}]]){
    assert.throws(()=>M.view(lib,{...h,...actorChange},{...permission,...change}));rejected++;
  }
}
assert.equal(groups.length,15);
console.log(JSON.stringify({groups:groups.length,refsPerSeat:refs/2,low,rejected}));
