'use strict';
const assert=require('node:assert/strict');
const {model,begin,replay,explore}=require('../campaign/playtesting70/model.cjs');
const {fork,seal}=require('./playtesting70-fixtures.cjs');
const m=model(fork()),seed=13;
assert.deepEqual(m.inventory,{areas:['pier'],actions:['fare','north','south','goal'],
  triggers:['tide'],gates:{fare:[],north:['fare'],south:['fare'],goal:['fare']},
  endings:['goal.1','goal.2'],conditions:['north','south'].map(eq=>({fact:'route',eq}))});
const s=begin(m,seed),fare=m.reader.act(s,'fare'),north=m.reader.act(fare,'north');
assert.equal(m.key(s),m.key({...s,log:['other']}));
assert.notEqual(m.key(s),m.key(fare));
assert.notEqual(m.key(north),m.key({...north,world:{...north.world,queue:[]}}));
assert.notEqual(m.key(north),m.key(m.reader.act(fare,'south')));
assert.throws(()=>replay(m,{seed,ids:['fake']}),/Unissued/);
assert.throws(()=>replay(m,{seed,ids:['north']}),/Unissued/);
const first=explore(m,{seed,budget:40});
assert.equal(first.stop,'exhausted');
for(const {s} of first.states.values())assert.deepEqual(replay(m,{seed,ids:s.commands}).s,s);
assert.deepEqual([...first.states.keys()],[...explore(m,{seed,budget:40}).states.keys()]);
console.log('1',first.states.size,first.edges.length,first.frontier,first.stop);
const {sample,diagnose}=require('../campaign/playtesting70/run.cjs');
const {lock,battle}=require('./playtesting70-fixtures.cjs');
const both=sample(m,{seed,budget:40});
assert.deepEqual(both.covered.endings.sort(),['goal.1','goal.2']);
assert.deepEqual(both.covered.triggers,['tide']);
assert.ok(both.cycles>0);
assert.deepEqual(both.failures,[]);
const trapped=sample(model(lock()),{seed,budget:40});
assert.deepEqual(trapped.failures.map(f=>f.code),['stranded']);
const tiny=sample(m,{seed,budget:1});
assert.ok(tiny.unknown&&tiny.stop==='budget'&&!tiny.failures.length);
assert.equal(diagnose({...m,reader:{...m.reader,restore(){throw Error()}}},s,1).code,'invalid-reload');
assert.equal(diagnose({...m,reader:{...m.reader,view:x=>({...m.reader.view(x),actions:[]})}},s,1).code,'empty-menu');
for(const [n,party,lose] of [[1,'standard',false],[37,'reverse',true]]){
  const r=sample(model(battle(lose)),{seed:n,party,budget:28,linear:true});
  console.log('2',n,party,r.actions,r.turns.length,r.covered.endings,r.defeats.length,r.frontier);
  assert.equal(r.defeats.length,+lose);assert.equal(r.covered.endings.length,+!lose);
  assert.equal(r.failures.length,0);
}
const v2=sample(model(require('./fixtures/gameplay67/vault.json')),{seed,budget:40});
console.log('2',v2.covered,v2.unknown,trapped.failures.map(f=>f.ids));
assert.ok(v2.covered.endings.length);
const {minimize}=require('../campaign/playtesting70/reduce.cjs');
const padded={...trapped.failures[0],ids:['walk:1:0','walk:0:0',...trapped.failures[0].ids]};
const minimal=minimize(model(lock()),padded,40);
assert.deepEqual(minimal.ids,trapped.failures[0].ids);
console.log('3.1',minimal.originalLength,minimal.ids.length,minimal.attempts);
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {benchmark,persist,reproduce}=require('../campaign/playtesting70/index.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'play70-'));
try{
  const options={budget:40,seeds:[13,37]},report=benchmark(lock(),options);
  const changed=persist(dir,report);
  assert.equal(changed.length,2);
  const file=path.join(dir,changed[0]),record=JSON.parse(fs.readFileSync(file,'utf8'));
  assert.equal(reproduce(lock(),record).code,'stranded');
  assert.throws(()=>reproduce(fork(),record),/revision/);
  const again=benchmark(lock(),options);
  assert.deepEqual(again,report);
  assert.deepEqual(persist(dir,again),[]);
  assert.deepEqual(report.missing.endings,['goal.1']);
  console.log('3.3',report.actions,report.runs.map(r=>r.unknown),record.regression.faultId);
}finally{fs.rmSync(dir,{recursive:true,force:true})}
const reed=model(require('./fixtures/gameplay67/reed.json'));
assert.deepEqual(reed.inventory.conditions.map(c=>c.eq),['rescue','shelter']);
const routes=sample(reed,{seed,budget:40});
console.log('reed',routes.covered.endings,routes.frontier);
assert.equal(routes.covered.endings.length,2);
const damaged=sample({...m,reader:{...m.reader,restore(){throw Error()}}},{seed,budget:40});
assert.deepEqual(damaged.failures.map(f=>f.code),['invalid-reload']);
// A zero-cost repeat action in a room with no satisfiable exit is a cycle,
// even though the menu still contains a non-movement command.
const cycle=fork();
cycle.objective.when=false;
cycle.events.length=1;
const bell=cycle.events[0];
delete bell.effects;delete bell.when;
bell.cost=0;bell.requires=[];
cycle.version=2;cycle.rules={facts:{}};
cycle.gameplay={version:1,actions:[{id:bell.id,actor:'active',repeat:'repeat',effects:[]}]};
const loop=sample(model(seal(cycle)),{seed,budget:120});
assert.equal(loop.frontier,0);
assert.deepEqual(loop.failures.map(f=>f.code),['closed-cycle']);
console.log('cycle',loop.actions,loop.cycles);
