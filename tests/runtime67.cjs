'use strict';
const assert=require('node:assert/strict');
const {compile}=require('../campaign/compiler64/index.cjs');
const {pin,verify,sha}=require('../campaign/compiler64/verify.cjs');
const {create}=require('../game/pack-adventure66.js');
const p=compile(`Adventure crossing | Ferry trial
Start pier
Room pier 0,0 | Pier | The ferry waits.
....
....
Inspect notice 0,0 | Notice | Read the fare.
Talk clerk 0,0 | Clerk | Take a ticket.
Inspect hatch 0,1 | Cobalt hatch | The bell rings.
Inspect wait 0,0 | Wait | The tide turns.
Goal 0,0 | Board the ferry`);
p.version=2;
p.rules={
  actors:{clerk:{}},
  facts:{clue:false,coins:2,ticket:false,trips:0,ready:false,hurt:false},
  events:{bell:{once:true,effects:[{fact:'ready',value:true}]}}
};
p.npcs[0].when={knows:'player',fact:'clue',eq:true};
p.objective.when={fact:'ready',eq:true};
const bell={event:'bell',delay:1};
const paid=[{counter:'trips',add:1},{witness:['clerk'],fact:'trips'},bell];
p.gameplay={
  version:1,sources:{bell:'notes:7'},inventory:{coins:'Coins',ticket:'Ticket'},
  actions:[
    {id:'notice',actor:'active',repeat:'once',effects:[{fact:'clue',value:true},{witness:['player'],fact:'clue'}]},
    {id:'clerk',actor:'active',repeat:'once',effects:[{witness:['clerk'],fact:'clue'},{fact:'ticket',value:true}]},
    {id:'hatch',actor:'ally',visible:{fact:'ticket',eq:true},repeat:'repeat',cost:{fact:'coins',amount:2},
      check:{sides:10,bonus:0,dc:5},effects:paid,
      failure:[...paid,{fact:'hurt',value:true},{damage:[2,6],type:'fire',target:'party',save:{stat:'dex',dc:15}}]}
  ]
};
p.revision=pin(p);
const game=create(verify(p));
const hash=s=>sha(JSON.stringify(game.save(s)));
const replay=s=>{
  const restored=game.restore(JSON.stringify(game.save(s)));
  assert.deepEqual(restored,s);
  return restored;
};
const offered=(s,id)=>game.view(s).actions.some(a=>a.id===id);
const locked=(s,id)=>game.view(s).locked.some(a=>a.id===id);
for(const [seed,hurt] of [[1,true],[1000,false]]){
  let s=game.start({seed});
  assert.doesNotMatch(JSON.stringify(game.view(s)),/hatch|Cobalt|bell|clue|Take a ticket/i);
  assert(locked(s,'clerk'));
  for(const id of ['clerk','hatch'])assert.throws(()=>game.act(s,id),/Unavailable/);
  s=game.act(s,'notice');
  assert(offered(s,'clerk'));
  s=game.act(s,'clerk');
  assert.deepEqual(s.world.knowledge.clerk,{clue:true});
  assert.throws(()=>game.act(s,'clerk'),/Unavailable/);
  assert(locked(s,'hatch'));
  s=game.act(s,'switch:ally');
  assert(offered(s,'hatch'));
  const before=hash(s),operationId='pay-once';
  for(const interrupt of ['beforeCost','afterCost']){
    assert.throws(()=>game.act(s,'hatch',{operationId,interrupt}),/Interrupted/);
    assert.equal(hash(s),before);
  }
  s=replay(game.act(replay(s),'hatch',{operationId}));
  assert.equal(s.world.facts.hurt,hurt);
  assert.equal(s.actors.some(a=>a.hp<a.maxHp),hurt);
  assert.equal(s.world.queue.length,1);
  assert.equal(s.world.knowledge.clerk.trips,1);
  assert.equal(s.world.facts.coins,0);
  assert.deepEqual(game.view(s).inventory,['Ticket']);
  assert(locked(s,'hatch')&&!offered(s,'goal'));
  const paidHash=hash(s);
  assert.deepEqual(game.act(s,'hatch',{operationId}),s);
  assert.throws(()=>game.act(s,'wait',{operationId}),/Conflicting/);
  s=game.act(s,'wait');
  assert.equal(s.world.queue.length,0);
  assert(offered(s,'goal'));
  s=replay(game.act(s,'goal'));
  assert(game.view(s).complete);
  assert.deepEqual(game.act(s,'hatch',{operationId}),s);
  console.log(hurt?'hazard':'safe',before,paidHash,hash(s));
}
// A scheduled expense during approach must not leave a payable-looking offer.
p.rules.events.expense={once:true,effects:[{fact:'coins',value:0}]};
p.gameplay.sources.expense='notes:6';
p.gameplay.actions[1].effects.push({event:'expense',delay:1});
p.revision=pin(p);
const expiring=create(verify(p));
const pending=['notice','clerk','switch:ally'].reduce(expiring.act,expiring.start());
assert.equal(pending.world.facts.coins,2);
assert(expiring.view(pending).locked.some(a=>a.id==='hatch'));
assert.throws(()=>expiring.act(pending,'hatch'),/Unavailable/);
assert.equal(pending.world.facts.coins,2);
