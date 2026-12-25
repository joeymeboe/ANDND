'use strict';
const assert = require('node:assert/strict');
const {simulate, compile, bind} = require('../campaign/consequences/index.cjs');
const {model} = require('../campaign/consequences/example.cjs');

const config = {depth:4,budget:300,walks:8,steps:10,seed:91};
const report = simulate(model(), config);
assert.deepEqual(report, simulate(model(), config));
assert.deepEqual(report.failures, []);
assert(!report.truncated);
for (const id of ['enter','leave','read','take','npc:watch:say:warn','npc:watch:escape','npc:watch:attack','npc:watch:say:route'])
  assert(report.coverage[id] > 0);
const fixture = model();
const atDepot = fixture.advance(fixture.initial(),'enter');
for (const command of ['take','npc:watch:attack']) {
  const triggered = fixture.advance(atDepot,command);
  const fact = command === 'take' ? 'theft' : 'challenge';
  assert(triggered.encounter.knowledge.watch[fact]);
  assert(!triggered.encounter.facts.ready);
  const after = fixture.actions(triggered).includes('npc:watch:escape')
    ? fixture.advance(triggered,'npc:watch:escape') : triggered;
  assert(!fixture.actions(after).includes('npc:watch:say:route'));
  if (command === 'take') assert(!fixture.actions(after).includes('take'));
  assert(fixture.advance(after,'read').encounter.facts.ready);
}
const core = compile({actors:{keeper:{status:'here'}},facts:{found:false},
  goals:{exit:{routes:[{when:{fact:'found',eq:true},lost:{actor:'keeper',key:'status',eq:'gone'}}]}}});
const broken = {
  initial:() => core.create(),
  actions:s => s.facts.found ? [] : ['wait','dismiss','trap'],
  advance:(s,id) => core.apply(s,{id:'op.'+Object.keys(s.receipts).length,seconds:1,effects:
    id === 'wait' ? [] : id === 'trap' ? [{fact:'found',value:true}] : [{actor:'keeper',patch:{status:'gone'}}]}),
  verify(s) { assert.notEqual(core.objectives(s).exit,'blocked','Essential exit blocked'); }
};
const injected = simulate(broken,{depth:3,walks:2,steps:4});
assert.deepEqual(injected.failures.map(f => f.path), [['dismiss'],['trap']]);
assert(injected.failures.every(f => f.phase === 'breadth'));
assert(simulate(broken,{budget:1,walks:0}).truncated);
for (const status of ['fled','surrendered','defeated','hostile']) {
  const api = bind({pin:'guard',street:'start',options:() => [{id:'meet',label:'Say hello'}]}, {
    actors:{host:{place:'inn',status}}, profiles:{host:{name:'Host',dialogue:[]}}, speakers:{meet:'host'}
  });
  assert.deepEqual(api.adapter.options({position:'inn',seconds:0},[]),[]);
}
console.log(JSON.stringify({report,injected:injected.failures}));
