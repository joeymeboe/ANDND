'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {sample}=require('../../campaign/production-world.cjs');
const {build}=require('../../campaign/engine-batch/quests.cjs');
const {run,read}=require('../../campaign/engine-batch/run.cjs');
const {repair,diagnose}=require('../../campaign/forge63/repair.cjs');

async function quests(store){
  const result=await run({only:['quests'],store,saveAs:'goals'});
  assert.deepEqual(result.summary.failed,{});
  const {rows,summary}=read(store,'goals').quests;
  assert.equal(summary.observed,4);
  assert.equal(summary.cancellations,4);
  assert.equal(summary.review,0);
  const assigned=rows.filter(r=>r.data.layer==='authoring'&&r.group!=='scope');
  assert.deepEqual(['action','transition','ending'].map(group=>assigned.filter(r=>r.group===group).length),[18,8,4]);
  assert(assigned.every(r=>r.state==='held'&&r.data.witness===null&&r.data.defined));
  assert.equal(result.groups.length,1);
  assert.equal(result.groups[0].code,'unregistered-story');
  assert.deepEqual(result.groups[0].ids,assigned.map(r=>r.id));
  const find=id=>rows.find(r=>r.id===id).data;
  assert.deepEqual(find('lantern/scope/untimed').excludedEndings,['late']);
  assert(find('lantern/scope/untimed').excludedActions.includes('alert'));
  for(const [op,seed,mode] of [['sneak',13,'combat'],['sneak',37,'exploration'],['charge',13,'combat'],['charge',37,'combat']]){
    const r=find('mine/goal/mine-den-patrol-'+op+'/'+seed);
    assert.deepEqual(r.observed,{area:'mine-den',mode,clock:6,sneak:mode==='exploration'});
    assert.deepEqual(r.back,{area:'mine-den',mode:'exploration',clock:0,sneak:false});
    assert(r.stale&&r.witness.commands.length===2&&r.witness.cancel.length===2);
    assert.equal(r.witness.last.mode,mode);
  }
  const subset={scenario:sample(),ids:['ask','ring'],seeds:[1],results:['dawn'],changes:['watch.offered.active']};
  const cut=build(subset);
  assert.equal(cut.summary.held,4);
  assert.equal(cut.summary.observed,0);
  const reused=await run({only:['quests'],store,from:'goals',build:()=>assert.fail('duplicate session')});
  assert.deepEqual(reused.summary.reused,['quests']);
}

async function forge(dir){
  const spec=require('../../campaign/forge63/compile/example.json');
  const checked=diagnose(spec);
  assert.equal(checked.trace,null);
  assert.equal(checked.authoring.layer,'authoring');
  assert.equal(checked.authoring.revision,checked.pack.revision);
  assert.equal(checked.holds[0].code,'unregistered-draft');
  assert.deepEqual(checked.authoring.inventory.areas,['pier','tower']);
  const duplicate=structuredClone(spec);
  duplicate.links[0].requires.push('token');
  const failed=repair(duplicate);
  assert(failed.rolledBack&&failed.attempts===1&&failed.rejected.holds[0].code==='unregistered-draft');
  assert.deepEqual(duplicate.links[0].requires,['token','token']);
  assert.equal(repair(duplicate,{previous:failed}).attempts,0);
  const bad=structuredClone(spec);
  bad.links[0].requires=['missing'];
  assert.equal(diagnose(bad).holds[0].reason,'unknown prerequisite missing');
  const plan={mode:'author',id:spec.id,sources:spec.sources,requirements:spec.requirements,paths:[]};
  let calls=0;
  const worker=({ticket})=>{calls++;return {ticket,results:[{id:'author',value:spec}]}};
  const {run}=require('../../campaign/forge63/index.cjs');
  for(let i=0;i<2;i++){
    const report=await run(plan,{dir,worker});
    assert.deepEqual(report.holds.map(r=>r.code),['unregistered-draft']);
    assert.equal(report.attempts,0);
    assert.equal(report.authoring.revision,checked.pack.revision);
    assert.equal(report.stage,undefined);
  }
  assert.equal(calls,1);
  assert(!fs.readdirSync(dir).some(k=>k.startsWith('catalog-')));
  await assert.rejects(require('../../campaign/forge63/stage/reader.cjs').reader(dir,'mine',{ids:[]}),/packaging is held/);
  assert(!require.cache[require.resolve('../../game/build.cjs')]);
}
async function test(){
  const store=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-goals-'));
  try{
    await forge(path.join(store,'author'));
    await quests(store);
    console.log('PASS Forge staged no drafts, one author dispatch. Four Mine outcomes and cancellations. Thirty historical goals held in one group.');
  }finally{fs.rmSync(store,{recursive:true,force:true})}
}
test().catch(error=>{console.error(error);process.exitCode=1});
