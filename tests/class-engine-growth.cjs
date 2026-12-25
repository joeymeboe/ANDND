'use strict';
const test=require('node:test');
const A=require('node:assert/strict');
const registry=require('../campaign/character-build/index.cjs').open();
const {build,replay}=require('../campaign/character-build/class-engine/growth.cjs');
const fighter={cls:'fighter',path:'champion',actor:'ally',level:5};

test('native choices advance the actual seat and path only at entry',()=>{
  const asi={'growth-asi-one':['con'],'growth-asi-two':['dex']};
  const spent=[];
  const result=build({...registry,evaluate(key,c,picks){
    A.deepEqual(c.spent,spent);
    if(c.level>1){
      A.equal(c.sheet.level,c.level-1);
      A.equal(c.award.source,'fixture');
    }
    spent.push(c.acquisition);
    const again=registry.evaluate(key,{...c,spent},picks);
    A.equal(again.eligible,false);
    A.deepEqual(again.grants,[]);
    return registry.evaluate(key,c,picks);
  }},{...fighter,picks:{4:asi}});
  const {steps,sheet}=result;
  A.deepEqual(steps.map(s=>s.provider.id),['fighter','fighter','champion','champion','champion']);
  A.equal(sheet.id,'ally');
  A.deepEqual(sheet.advances,steps.slice(1).map(({level,picks})=>({level,picks})));
  A.deepEqual(steps[3].grants.find(g=>g.type==='level').improved,{con:1,dex:1});
  A.deepEqual(replay(registry,JSON.parse(JSON.stringify(result))),result);
  steps[2].acquisition=steps[1].acquisition;
  A.throws(()=>replay(registry,result),/reused/);
});

test('Mystic replays learning and capacity from the original picks',()=>{
  const request={cls:'mystic',path:'mystic-soul-knife',actor:'hero',level:5};
  const start=build(registry,{...request,level:1}).steps[0].picks;
  start.disciplines=['psychic-assault'];
  const result=build(registry,{...request,picks:{1:start}});
  A.deepEqual(result.steps.map(s=>s.grants.find(g=>g.type==='psi-capacity').maxPsi),[4,6,14,17,27]);
  A.equal(result.sheet.history.length,5);
  A.equal(result.sheet.learning.disciplines[0],'psychic-assault');
  A.deepEqual(replay(registry,JSON.parse(JSON.stringify(result))),result);
  result.sheet.history[0].actor='ally';
  A.throws(()=>replay(registry,result),/differs/);
});

test('reject held, foreign, premature, omitted and extra choices',()=>{
  for(const change of [{level:6},{actor:'other'},{path:'assassin'},{cls:'rogue',path:'thief'},
    {picks:{2:{'growth-subclass':['champion']}}},{picks:{3:{}}},{picks:{3:{'growth-subclass':['battle-master']}}},
    {picks:{6:{}}},{picks:{1:{}}},{award:{verified:true}}])
    A.throws(()=>build(registry,{...fighter,...change}));
});

test('planner joins only learned powers, actual starts and exact price holds',()=>{
  const engine=require('../campaign/character-build/index.cjs').classEngine();
  const request={cls:'mystic',path:'mystic-avatar',actor:'hero',level:1};
  const picks=engine.build(request).steps[0].picks;
  picks.disciplines=['mastery-of-force'];
  const one=engine.build({...request,picks:{1:picks}});
  const plan=engine.plan(one);
  const boost=p=>p.powers.find(r=>r.mode==='grasp-boost'&&r.cost===1);
  A.equal(boost(plan).state,'later');
  A.equal(boost(plan).starts,3);
  A(plan.powers.some(r=>r.mode==='call-to-inaction'&&r.state==='held'&&r.reason&&!r.hasTurnAction));
  A(!plan.powers.some(r=>r.mode==='desiccate'));
  const three=engine.advance(engine.advance(one));
  A.equal(boost(engine.plan(three)).state,'supported');
  A.equal(one.level,1);
  A.throws(()=>engine.advance(one,{unknown:[]}));
  picks.disciplines=['mastery-of-water'];
  const water=engine.plan(engine.build({...request,picks:{1:picks}}));
  A.deepEqual(water.actions.cards.filter(c=>c.id==='desiccate').map(r=>r.cost),[1,2]);
  A(water.powers.some(r=>r.mode==='desiccate'&&r.cost===3&&r.state==='later'&&!r.hasTurnAction));
  const native=engine.plan(engine.build(fighter));
  A(native.earned.includes('extra-attack'));
  A.deepEqual(native.actions.cards.map(c=>c.id),['second-wind']);
});

test('one queue ID creates a legal case without enabling a held price',()=>{
  const engine=require('../campaign/character-build/index.cjs').classEngine();
  const id='mystic/mode/exp-titanic-presence/exp-provoke/';
  const {selected,cards,build}=engine.example(id+'2',{actor:'ally'});
  A.equal(build.actor,'ally');
  A.equal(selected.state,'held');
  A.deepEqual(cards,[]);
  A.equal(engine.example(id+'1').selected.state,'supported');
  A.equal(engine.example('mystic/mode/mastery-of-force/grasp-boost/1').build.level,3);
  A.equal(engine.example('mystic/talent/energy-beam/talent/0').cards.length,5);
  A.throws(()=>engine.example(id+'6'));
});
