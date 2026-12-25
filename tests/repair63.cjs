'use strict';
const assert=require('node:assert/strict');
const {diagnose,repair,route}=require('../campaign/forge63/repair.cjs');
const sample=require('../campaign/forge63/compile/example.json');
const {model,replay}=require('../campaign/playtesting70/model.cjs');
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
assert.deepEqual(fixed.holds,[]);
assert.deepEqual(broken,input);
assert.deepEqual(fixed.spec,sample);
assert.equal(fixed.before.holds[0].path,'actions.4.requires');
assert.deepEqual(fixed.trace.missing,[]);
assert(fixed.trace.unknown>0);
assert(fixed.trace.covered.includes('return'));
assert.equal(repair(broken,{previous:resume(fixed)}).attempts,0);
assert.equal(repair(fixed.spec).attempts,0);
assert.equal(repair(broken,{maxAttempts:0}).attempts,0);
const winner=fixed.trace.paths.find(p=>p.goals.includes('goal')&&p.ids.includes('return'));
const {s,checkpoints}=replay(model(fixed.pack),winner);
assert.equal(s.mode,'complete');
assert(s.world.fired.passage);
assert.equal(checkpoints.length,winner.restores);
assert.deepEqual(checkpoints.at(-1),winner.last);
const explicit={ids:['walk:1:0','ask','token','enter','return','enter','guard','attack:foe','ring','goal']};
assert.deepEqual(diagnose(sample,{budget:1,traces:[explicit]}).holds,[]);
assert(diagnose(sample,{budget:1}).holds.some(h=>h.reason.includes('bounded')));
assert(diagnose(sample,{traces:[{ids:['goal']}]}).holds.some(h=>h.path==='traces.0'));

const compact={order:['ask','token','enter','return','enter','guard','ring','goal'],walk:true};
const expanded=route(fixed.pack,compact);
assert(expanded.ids.some(id=>id.startsWith('walk:')));
assert(expanded.ids.includes('attack:foe'));
assert.deepEqual(diagnose(sample,{budget:0,traces:[compact]}).holds,[]);
const long=diagnose(sample,{budget:0,traces:[{...compact,restore:'final'}]});
assert.deepEqual(long.holds,[]);
assert.equal(long.trace.paths[0].restores,1);
assert.deepEqual(long.trace.paths[0].last,replay(model(fixed.pack),expanded).checkpoints.at(-1));
assert.throws(()=>route(fixed.pack,{...compact,combatLimit:0}),/combat budget/);
assert.throws(()=>route(fixed.pack,{order:['goal']}),/step 0/);

const bad=copy();
bad.links[0].from=['pier',3,1];
const blocked=repair(bad);
assert.equal(blocked.holds[0].path,'links.0.from');
assert.equal(blocked.attempts,0);
const move=reviewed(blocked,'links.0.from',sample.links[0].from);
assert.deepEqual(repair(bad,{patch:move}).holds,[]);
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
assert.deepEqual(repair(missing,{patch}).holds,[]);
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
assert(noGoal.holds.some(h=>h.path==='actions.4.when'));
assert.equal(noGoal.attempts,0);
assert.deepEqual(repair(stalled,{patch:reviewed(noGoal,'actions.4.when',sample.actions[4].when)}).holds,[]);
const protectedSpec=copy();
protectedSpec.sources[0].text+='!';
assert.equal(repair(protectedSpec).holds[0].path,'sources.0');
console.log(JSON.stringify({winner:winner.ids,restores:winner.restores,unknown:fixed.trace.unknown,
  rollback:rollback.rejected.holds[0],repeatAttempts:0}));
