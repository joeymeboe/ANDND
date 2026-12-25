'use strict';
const assert=require('node:assert/strict');
const {interpret}=require('../campaign/interpretation68/index.cjs');
const input=`Instructions
1. Turn the wheel
2. Open the gate
01: Wind
02: Rain
Random weather (d4)
1. Hail
2-4. Sun
Room 3: Road
Player: The path narrows.
Keyed areas:
1. North
2. South
Procedure:
1. Take the bell
A7. Ridge
## 9. Spire`;
const d=interpret(input);
assert.deepEqual(d.candidates.filter(c=>c.kind==='area').map(c=>c.key),['3','1','2','a7','9']);
assert.deepEqual(d.candidates.find(c=>c.kind==='table').faces,[1,2,3,4]);
for(const i of [2,3,4,5,15])assert.equal(d.dispositions[i-1].status,'held');
assert(!d.loadable);
console.log('68.1.2 safety',d.spans.length);
