'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {model,begin,replay,explore,inventoryOf}=require('../campaign/playtesting70/model.cjs');
const {benchmark,persist,reproduce}=require('../campaign/playtesting70/index.cjs');
const {sample,diagnose}=require('../campaign/playtesting70/run.cjs');
const {minimize,checkpointFault}=require('../campaign/playtesting70/reduce.cjs');
const {fork,lock,battle,seal}=require('./playtesting70-fixtures.cjs');

// Historical definitions and formerly playable pilots retain their inventories.
// No compiled object can be substituted for even the identically named reader.
const p=fork();
assert.deepEqual(inventoryOf(p),{areas:['pier'],actions:['fare','north','south','goal'],
  triggers:['tide'],gates:{fare:[],north:['fare'],south:['fare'],goal:['fare']},
  endings:['goal.1','goal.2'],conditions:['north','south'].map(eq=>({fact:'route',eq}))});
const cycle=fork();
cycle.objective.when=false;
cycle.events.length=1;
const bell=cycle.events[0];
delete bell.effects;delete bell.when;
bell.cost=0;bell.requires=[];
cycle.version=2;cycle.rules={facts:{}};
cycle.gameplay={version:1,actions:[{id:bell.id,actor:'active',repeat:'repeat',effects:[]}]};
const vault=require('./fixtures/gameplay67/vault.json'),reed=require('./fixtures/gameplay67/reed.json');
assert.deepEqual(inventoryOf(reed).conditions.map(c=>c.eq),['rescue','shelter']);
assert.deepEqual(inventoryOf(vault).triggers,['alarm']);
for(const pack of [p,lock(),battle(),battle(true),reed,vault,seal(cycle),seal({...fork(),id:'mine'})]){
  assert(inventoryOf(pack).actions.length);
  assert.throws(()=>model(pack),/Unregistered/);
}
assert.throws(()=>model({...p,revision:'0'.repeat(64)}),/revision/);
assert.throws(()=>model('harbor'),/Unregistered/);

const m=model('mine'),seed=13,s=begin(m,seed);
assert.equal(s.areaId,'mine-den');
assert.equal(m.key(s),m.key({...s,log:['other']}));
assert.throws(()=>replay(m,{seed,ids:['fake']}),/Unissued/);
assert.throws(()=>replay(m,{seed,ids:['north']}),/Unissued/);
assert.throws(()=>begin(m,seed,'unregistered'),/Unknown party/);
const first=explore(m,{seed,budget:1});
assert.equal(first.stop,'budget');
assert.notEqual(m.key(s),m.key(first.edges[0].next));
for(const node of first.states.values())assert.deepEqual(replay(m,{seed,ids:node.s.commands}).s,node.s);
assert.deepEqual([...first.states.keys()],[...explore(m,{seed,budget:1}).states.keys()]);
const tiny=sample(m,{seed,budget:1});
assert(tiny.unknown&&tiny.stop==='budget'&&!tiny.failures.length);
assert.equal(diagnose({...m,reader:{...m.reader,view:x=>({...m.reader.view(x),actions:[]})}},s,1).code,'empty-menu');
// Inject only into this local observation. The registered session, authoring
// examples and CLI have no mechanism to request these faults.
const damaged={...m,reader:{...m.reader,restore(){throw Error('interrupted fixture')}}};
const failure=sample(damaged,{seed,budget:1}).failures[0];
assert.equal(failure.code,'invalid-reload');
assert.deepEqual(minimize(damaged,failure,1).ids,[]);
for(const [kind,code] of [['walk','stranded'],['inspect','closed-cycle']]){
  const id='opaque';
  const loop={...m,reader:{...m.reader,view:s=>({...m.reader.view(s),actions:[{id,kind}]}),act:s=>s}};
  const trapped=sample(loop,{seed,budget:1});
  assert.equal(trapped.frontier,0);
  assert.deepEqual(trapped.failures.map(f=>f.code),[code]);
  const padded={...trapped.failures[0],ids:[id,id]};
  assert.deepEqual(minimize(loop,padded,1).ids,[]);
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'play70-'));
try{
  const options={budget:2,seeds:[13,37]},report=benchmark('mine',options);
  assert.equal(report.pack,'mine');
  assert.equal(report.revision,m.p.revision);
  assert.deepEqual(report.runs.map(r=>[r.seed,r.party]),[[13,'standard'],[37,'reverse']]);
  assert.equal(report.actions,4);
  assert.deepEqual(report.regressions,[]);
  assert.deepEqual(report.missing.endings,['complete']);
  for(const run of report.runs){
    assert(run.unknown>0&&run.witness.ids.length>0);
    assert.deepEqual(replay(m,run.witness).checkpoints,run.witness.checkpoints);
  }
  assert.deepEqual(persist(dir,report),['coverage.json']);
  assert.deepEqual(persist(dir,report),[]);
  const raw=fs.readFileSync(path.join(dir,'coverage.json'));
  assert.deepEqual(JSON.parse(raw),report);
  const record={pack:'mine',revision:report.revision,budget:1,regression:minimize(damaged,failure,1)};
  assert.throws(()=>reproduce('mine',{...record,revision:'0'.repeat(64)}),/revision/);
  assert.throws(()=>reproduce('mine',{...record,pack:'house'}),/campaign/);
  assert.throws(()=>reproduce('mine',{...record,budget:2}),/metadata/);
  assert.throws(()=>reproduce('mine',record),/did not reproduce/);
  assert.throws(()=>reproduce('mine',{...record,regression:{...record.regression,party:'reverse'}}),/checkpoint/);

  // One stale clock, surrounded by other valid steps and a second party.
  const stale=structuredClone(report);
  stale.runs[1].witness.checkpoints[1].time++;
  const fault=checkpointFault(m,report,stale);
  assert.equal(fault.originalLength,2);
  assert.equal(fault.ids.length,1);
  assert.equal(fault.party,'reverse');
  assert.deepEqual(replay(m,fault).checkpoints.at(-1),fault.expected);
  assert.throws(()=>checkpointFault(m,report,{...stale,budget:3}),/identity/);
  const unrelated=structuredClone(stale);
  unrelated.runs[1].witness.checkpoints[1].hp[0]--;
  assert.throws(()=>checkpointFault(m,report,unrelated),/Ambiguous/);
  stale.runs[1].witness.ids.reverse();
  assert.throws(()=>checkpointFault(m,report,stale),/Unrelated/);
  if(process.argv[2]==='--fixture')process.stdout.write(raw);
  else console.log('PASS registered Mine replay, reduced checkpoint, command and registration denials, synthetic restore and closed-region faults.');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
