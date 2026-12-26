'use strict';
const assert=require('node:assert/strict');
const {diagnose,repair,route}=require('../campaign/forge63/repair.cjs');
const sample=require('../campaign/forge63/compile/example.json');
const {model}=require('../campaign/playtesting70/model.cjs');
const copy=()=>structuredClone(sample);
const resume=x=>JSON.parse(JSON.stringify(x));
function reviewed(r,path,value){
  const h=r.holds.find(h=>h.path===path);
  return {base:r.base,reviewed:true,reason:'Checked original authored fixture',source:h.source,
    path,old:path.split('.').reduce((o,k)=>o[k],r.spec),value};
}

const broken=copy();
broken.actions[4].requires.push('ring');
const input=resume(broken);
const fixed=repair(broken);
assert.equal(fixed.attempts,1);
const valid=diagnose(sample);
function registrationHeld(candidate){
  assert.equal(candidate.rolledBack,true);
  assert.equal(candidate.rejected.trace,null);
  assert.deepEqual(candidate.rejected.holds.map(h=>h.code),['unregistered-draft']);
  assert.deepEqual(candidate.rejected.authoring,valid.authoring);
}
registrationHeld(fixed);
assert.deepEqual(broken,input);
assert.deepEqual(fixed.spec,broken);
assert.equal(fixed.before.holds[0].path,'actions.4.requires');
assert.equal(repair(broken,{previous:resume(fixed)}).attempts,0);
assert.equal(repair(sample).attempts,0);
assert.equal(repair(broken,{maxAttempts:0}).attempts,0);
assert.throws(()=>model(valid.pack),/Unregistered/);
const explicit={ids:['walk:1:0','ask','token','enter','return','enter','guard','attack:foe','ring','goal']};
const compact={order:['ask','token','enter','return','enter','guard','ring','goal'],walk:true};
for(const path of [explicit,compact,{...compact,restore:'final'},{ids:['goal']}]){
  const r=diagnose(sample,{budget:1,traces:[path]});
  assert.deepEqual(r.holds.map(h=>h.code),['unregistered-draft']);
  assert.equal(r.trace,null);
}
assert.throws(()=>route(valid.pack,compact),/Unregistered/);
assert.throws(()=>route(valid.pack,{...compact,combatLimit:-1}),/invalid route/);
assert.equal(diagnose(sample,{budget:-1}).holds[0].path,'options');

const bad=copy();
bad.links[0].from=['pier',3,1];
const blocked=repair(bad);
assert.equal(blocked.holds[0].path,'links.0.from');
assert.equal(blocked.attempts,0);
const move=reviewed(blocked,'links.0.from',sample.links[0].from);
registrationHeld(repair(bad,{patch:move}));
for(const override of [{base:'stale'},{path:'links.0.name'},{source:'raw:1'},{old:null},{reviewed:false},{reason:''},{extra:true}]){
  const rejected=repair(bad,{patch:{...move,...override}});
  assert.equal(rejected.attempts,0);
  assert(rejected.holds.some(h=>h.path==='patch'));
}

const missing=copy();
missing.links[0].requires=['tokne'];
const incident=repair(missing);
assert.equal(incident.holds[0].path,'links.0.requires.0');
const patch=reviewed(incident,'links.0.requires.0','token');
registrationHeld(repair(missing,{patch}));
// The sentry is beyond the entrance. Using it as a key would block the victory requirement.
const wrong={...patch,value:'guard'};
const rollback=repair(missing,{patch:wrong});
assert.equal(rollback.rolledBack,true);
assert.equal(rollback.attempts,1);
assert.deepEqual(rollback.spec,missing);
assert(rollback.rejected.holds.some(h=>h.reason.includes('unreachable')));
assert.equal(repair(missing,{patch:wrong,previous:resume(rollback)}).attempts,0);

const stalled=copy();
stalled.actions[4].when.eq=false;
const noGoal=repair(stalled);
assert.equal(noGoal.holds[0].code,'unregistered-draft');
assert.equal(noGoal.attempts,0);
assert(!noGoal.trace);
const protectedSpec=copy();
protectedSpec.sources[0].text+='!';
assert.equal(repair(protectedSpec).holds[0].path,'sources.0');
console.log('PASS static repairs, rollback, malformed routes and stale patches. HELD goal search and replay.');
