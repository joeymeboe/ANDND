'use strict';
const A=require('node:assert/strict');
const {assess,summary}=require('../../campaign/playtesting70/scenarios.cjs');
const goal={id:'fixture',goal:'Pay once'},row={id:'debit',layer:'session',status:'passed',
  expected:{paid:1},observed:{paid:1}};
function run(...cases){return assess(goal,{id:goal.id,cases},{controls:true})}
const ui={...row,layer:'controls'};
A.equal(run(row,ui).outcome,'passed');
const broken=run(row,{...ui,observed:{paid:2}});
A.equal(broken.counts.failed,1);A.equal(broken.outcome,'failed');
A.equal(summary(broken).exceptions[0].layer,'controls');
A.equal(run(row,ui,{id:'boot',layer:'device',status:'unavailable'}).outcome,'partial');
for(const c of [row,{...ui,status:'yes'},{...ui,observed:undefined},{...ui,expected:NaN},
                {...ui,layer:'device'}])A.throws(()=>run(row,c));
A.throws(()=>run(row));
A.throws(()=>assess(goal,{id:'other',cases:[row]}));
console.log('PASS independent results, refusal, partial evidence and layers');
