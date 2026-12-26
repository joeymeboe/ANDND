'use strict';
const A=require('node:assert/strict');
const {snapshot,compare}=require('../tools/automation_checks/gear-impact.cjs');
const before=snapshot(),after=structuredClone(before);
const example=(role,ids)=>({role,parts:ids.map(id=>({id:'#'+id,family:before.gear[id].family}))});
const proof={registry:before.registry,visibility:{rows:[
 example('rogue',['shortsword','dagger','leather']),example('fighter',['longsword','shield','mail'])
]}};
A.deepEqual(compare(before,after,proof).changes,[]);
for(const id of ['dagger','shortsword','rapier','longbow'])after.gear[id].hash='changed';
delete after.gear.shield;
const result=compare(before,after,proof);
A.deepEqual(result.commands,['node tests/automation-gear.cjs --webgl --family blade']);
A.deepEqual(result.needsIndividualReview,['longbow','rapier','shield']);
A.deepEqual(result.changes.find(c=>c.id==='dagger').examples,[{role:'rogue',exact:true},{role:'fighter',exact:false}]);
A.equal(result.changes.find(c=>c.id==='rapier').coverage,'family only');
A.throws(()=>compare(before,after,{...proof,registry:'stale'}),/matching prior/);
console.log('PASS',Object.keys(before.gear).length,'gear streams, unchanged, exact, family-only, absent, removed, stale, deduplicated commands');
