'use strict';
const assert=require('node:assert/strict');
const {recognize}=require('../campaign/interpretation68/rules.cjs');
const {apply}=require('../campaign/interpretation68/tables.cjs');
const read=input=>apply(recognize(input));
const records=(d,kind)=>d.candidates.filter(c=>c.kind===kind);
const table=d=>records(d,'table')[0];
const structure=d=>d.issues.filter(q=>q.reason==='Identify numbered row');
const groups=d=>new Set(structure(d).map(q=>q.group||q.refs[0]));
const d=read('Keyed areas:\n1. Hill\nProcedure:\n1. Choose a color\n2. Rotate the wheel\nRoom 2: Pier\nRoll 1d4\n1–2 Wind\n3–4 Sun\nRoll d2\n1. Wind\n2. Rain\nRoom 3: Ridge');
assert.deepEqual(records(d,'area').map(c=>c.key),['1','2','3']);
assert.equal(records(d,'table').length,2);
assert.deepEqual(records(d,'numbered-list')[0].rows.map(r=>r.number),[1,2]);
assert.equal(groups(read('1. Choose\n2. Rotate\n1. Repeat\n2. Draw')).size,2);
assert.equal(groups(read('1. Choose\n2. Rotate\f3. Choose\n4. Repeat')).size,2);
console.log('1.1 keyed rooms, separate regions, reset and page boundaries');
const data=read('Roll 1d6\n1–3 Wind from\nthe north\n4—6 Rain\nRoom A: Dock');
assert.deepEqual(table(data).faces,[1,2,3,4,5,6]);
assert.deepEqual(table(data).rows.map(r=>r.outcome),['Wind from the north','Rain']);
assert.deepEqual(table(data).rows[0].refs,data.spans.slice(1,3).map(s=>s.id));
const fault=d=>d.issues.some(q=>q.reason.includes('die faces'));
assert(!fault(data));
for(const rows of ['1–2 A\n4–6 B','1–4 A\n4–6 B','1–6 A\n6 B','1–7 A','4–1 A','0–6 A']){
  assert(fault(read('Roll d6\n'+rows)),rows);
}
for(const die of ['d?','dX','2d6','d6+2','d0','d120']){
  const x=read('Table '+die+'\n1–3 A\n4–6 B');
  assert.equal(table(x).sides,null,die);
  assert.deepEqual(table(x).faces,[]);
  assert(x.issues.some(q=>q.reason==='Identify table die'));
}
assert.equal(records(read('Roll 1d4 points of damage.'),'table').length,0);
assert.equal(records(data,'action').length,0);
console.log('1.2 complete partition, wrap, gaps, overlap, bounds, unknown and compound dice');
const x=read('Instructions:\n1. Turn left\n2. Choose a card\n3. Take 1d4 damage\n4. Lose 3 hp');
assert.equal(groups(x).size,1);
assert.deepEqual([...new Set(structure(x).flatMap(q=>q.refs))].sort(),x.spans.map(s=>s.id).sort());
assert.deepEqual(x.issues.filter(q=>q.reason==='Review possible row effect').map(q=>q.refs),x.spans.slice(-2).map(s=>[s.id]));
assert.equal(records(x,'area').length,0);
assert.equal(records(x,'action').length,0);
assert.equal(records(x,'numbered-list')[0].rows.length,4);
const y=read('Roll d2\n1. Wind\n2. Take 1d4 damage');
assert.deepEqual(y.issues.map(q=>q.refs),[[y.spans[2].id]]);
console.log('1.3 shared schema, full refs, independent list and die effects');
const box=(text,x,y)=>({text,box:[x,y,x+25,y+10]});
const native=read({pages:[{lines:[box('d6',10,10),box('Result',60,10),
  box('1–2',10,23),box('Wind from',60,23),box('the sea',60,36),
  box('3–6',10,49),box('Mist',60,49)]}]});
assert.deepEqual(table(native).rows.map(r=>r.refs.length),[3,2]);
assert.deepEqual(table(native).faces,[1,2,3,4,5,6]);
assert.equal(table(native).rows[0].outcome,'Wind from the sea');
assert(!fault(native));
console.log('1 native split and wrapped cells retained');
