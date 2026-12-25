'use strict';
const assert=require('node:assert/strict');
const {setup,cold}=require('./knowledge.cjs');
const {p}=require('./geometry.cjs');
const {issue,expire}=require('../../campaign/spell-rulings/servant.cjs');
for(const actor of ['hero','ally']){
  const {s}=setup(actor);
  s.servants={force:{caster:actor,until:3700,medium:true,hp:1,str:2,ac:10,invisible:true,position:p(0,0)}};
  const e={actor,revision:1,stamp:'room',instance:'force',option:'fold'};
  const task={approved:true,household:true,completed:true,interactions:1,destination:p(3,0),
    path:[0,1,2].map(i=>({from:p(i,0),to:p(i+1,0),open:true,feet:5}))};
  const proof={actor,revision:1,turn:9,paid:'bonus',options:{fold:task}};
  const next=issue(s,e,proof);
  assert.deepEqual(next.servants.force.position,task.destination);assert(!next.servants.force.order);
  assert.throws(()=>issue(next,{...e,revision:2},{...proof,revision:2}));
  for(const patch of [{attack:true},{check:true},{interactions:2},{household:false}])
    assert.throws(()=>issue(s,e,{...proof,options:{fold:{...task,...patch}}}));
  assert.deepEqual(issue(s,e,{...proof,options:{fold:{...task,destination:p(13,0)}}}).servants,{});
  assert.deepEqual(expire({...next,clock:3700}).servants,{});
  const dead=cold(next);dead.servants.force.hp=0;assert.deepEqual(expire(dead).servants,{});
  assert.deepEqual(next.units,s.units);
}
console.log('PASS both seats, bounded domestic task, one command per turn, no actor or sight grant.');
