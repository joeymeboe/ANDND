'use strict';
const assert = require('node:assert/strict');
const {packets,resolve} = require('../campaign/forge63/resolve.cjs');

function fixture(lines,ranges) {
  const input = {pages:[{doc:'notes',page:1,lines}]};
  const options = {ranges};
  const jobs = packets(input,options).filter(j=>j.payload.children[0].reason==='Source claim');
  const children = jobs.flatMap(j=>j.payload.children);
  const make = (index,kind,value,citations) => {
    const child = children[index];
    return {child:child.id,kind,value,citations:citations ?? child.ranges};
  };
  function check(groups) {
    return resolve(input,jobs.map(({id,payload})=>({id,revision:payload.revision,
      claims:groups.flat().filter(c=>payload.children.some(k=>k.id===c.child))})),options);
  }
  return {make,check,parts:i=>children[i].ranges};
}
const amounts = fixture(['Three to','seven wolves sleep.', '0–4 barrels.', '3 or 7 wolves sleep.',
  'A mural depicts 3-7 wolves.', 'No 3-7 wolves guard the door.', 'Three to seven wolves sleep.'],
  [[1,2],[3,3],[4,4],[5,5],[6,6],[7,7]]);
const pop = {name:'wolves',count:{interval:[3,7]}};
const result = amounts.check([[amounts.make(0,'encounter',pop)],
  [amounts.make(1,'entity',{name:'barrel',count:{interval:[0,4]}})],
  ...[2,3,4].map(i=>[amounts.make(i,'entity',pop)]),
  [amounts.make(5,'entity',{name:'wolves',count:7})]]);
assert.deepEqual(result.claims.map(c=>c.lines),[[1,2],[3]]);
assert.ok(result.claims.every(c=>!c.executable));
assert.deepEqual(result.claims[0].pages.map(p=>p.line),[1,2]);
assert.equal(amounts.check([[amounts.make(0,'entity',pop,amounts.parts(0).slice(1))]]).claims.length,0);

const first = 'If the lever turns, the bridge rises.';
const second = 'The guards arrive if the gong sounds.';
const block = fixture([first+' '+second,'Roll 1d4','1–2. A bird','crosses the water.','3–4. A fish jumps.'],[[1,5]]);
const [line,...table] = block.parts(0);
const claims = [
  block.make(0,'action',{id:'lever',prerequisites:['If the lever turns,'],effects:['the bridge rises.']},
    [{...line,end:first.length}]),
  block.make(0,'action',{id:'gong',prerequisites:['if the gong sounds.'],effects:['The guards arrive']},
    [{...line,start:first.length+1}]),
  block.make(0,'table',{faces:[1,2,3,4],rows:[{lo:1,hi:2,outcome:'A bird crosses the water.'},
    {lo:3,hi:4,outcome:'A fish jumps.'}]},table)
];
assert.deepEqual(block.check([claims]).claims.map(c=>c.lines),[[1],[1],[2,3,4,5]]);
for (const mutate of [
  a=>a.shift(),a=>a[0].value.prerequisites=[],a=>a[1].value.id='lever',
  a=>a[2].citations.splice(2,1),a=>a[2].value.rows[0].outcome='Another bird.'
]) {
  const bad=structuredClone(claims);mutate(bad);
  assert.equal(block.check([bad]).claims.length,0);
}
console.log('resolve63 intervals, native wraps, action partitions and complete table passed');
