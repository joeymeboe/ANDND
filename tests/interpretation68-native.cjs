'use strict';
const assert=require('node:assert/strict');
const {interpret}=require('../campaign/interpretation68/index.cjs');
const line=(text,y,boldPrefix)=>({text,box:[10,y,90,y+10],method:'native',boldPrefix});
const input={pages:[{doc:'s1',page:1,lines:[
  line('1. Beacon: extinguish it.',10,'1. Beacon:'),
  line('2. Strand',30,'2. Strand'),
  line('3. Basin',50),
  line('4. Wait',70),
  {...line('5. Coin',90,'5. Coin'),role:'table'}],
  labels:[{panel:'m',text:'3',box:[100,20,110,30]}]}],
  locations:[{doc:'s1',page:1,key:'3',panel:'m',box:[100,20,110,30],title:'Basin',reasons:['exact key'],
    description:{doc:'s1',page:1,box:[10,50,90,60]}}]};
const result=interpret(input);
assert.deepEqual(result.candidates.filter(c=>c.kind==='area').map(c=>c.title),['Beacon','Strand','Basin']);
assert.equal(result.spans[2].layout.anchor.panel,'m');
assert.equal(result.dispositions[0].status,'held');
assert(!result.pack);
const conflict=interpret({...input,conflicts:[{key:'3'}]});
assert(!conflict.candidates.some(c=>c.key==='3'));
assert.match(conflict.questions.find(q=>q.refs.includes(conflict.spans[2].id)).reason,/Conflicting/);
console.log(result.rules);
