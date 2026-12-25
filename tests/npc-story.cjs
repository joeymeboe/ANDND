// Public story, actual game modules and an in-memory save. No device or model.
'use strict';
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,area:ferry,disk}=require('./area-lib.cjs');
const {engage}=require('../campaign/autoplay-linked.cjs');
const body=require('../campaign/lockhouse-story.json');
const doc={...body,encounter:{at:'quay',label:'Enter the lockhouse',
  map:require('../campaign/lockhouse-map.json'),victoryFact:'power-restored'}};
const area=A.read(A.pack(doc)),map=area.encounter.map;
const fresh=(seed=9)=>P.create(area,{play:'0123456789abcdef01234567',seed,rng:2});
const send=(s,x,board)=>P.step(area,s,P.request(area,s,typeof x==='string'?{verb:x}:x),board);
const run=(s,...actions)=>actions.reduce((state,x)=>send(state,x),s);
const talk={verb:'talk',id:'ivo'},check={verb:'check',id:'survey'};
const take={verb:'take',id:'key'},show={verb:'show',id:'show-key'};
const ask=text=>({verb:'consult',text}),promise=ask('I promise Ivo I will return.');
const finish=id=>({verb:'finish',id});
const response=s=>send(s,talk).history.at(-1).line;
const view=s=>P.view(area,s);
const endings=s=>P.options(area,s).filter(x=>x.verb==='finish').map(x=>x.id);
let passed=0;
function test(id,description,fn){
  fn();
  console.log('PASS '+id+' · '+description);
  passed++;
}

// The independent autoplay agent supplies tactics. Each command still goes
// through the real Square and AreaStore code, including both floor transitions.
function expedition(play,{solo=false,omitCrank=false}={}){
  let slot={area,play,draft:'',board:S.create(map,play.seed,'wizard')};
  const checkpoints={};
  function commit(command){
    slot=V.advanceBoard(slot,S.step(map,slot.board,command));
  }
  const player={get slot(){return slot},get board(){return slot.board},send:commit};
  function walk(command){
    commit(command);
    if(slot.board.walk)commit({kind:'finish'});
  }
  const passage=id=>walk({kind:'passage',id});
  if(solo)commit({kind:'wait'});
  assert.equal(engage(player),'victory');
  checkpoints.quay=slot;
  passage('enter');
  if(!omitCrank)walk({kind:'take'});
  passage('ascend');
  assert.equal(engage(player),'victory');
  checkpoints.loft=slot;
  passage('descend');
  checkpoints.before=slot;
  passage('leave');
  checkpoints.returned=slot;
  if(solo)commit({kind:'join'});
  else commit({kind:'select',actorId:'ally'});
  checkpoints.later=slot;
  return checkpoints;
}

test('1.1','Quay opens directly onto a job and a map, without a clock',()=>{
  assert(!('digest' in body||'encounter' in body));
  const s=fresh(),v=view(s);
  assert.equal(v.clock,undefined);
  assert.equal(v.actions[0].label,'Talk to Ivo');
  assert.equal(v.encounter,'Enter the lockhouse');
  assert.match(response(s),/brass crank/);
  assert.deepEqual(endings(s),[]);
  assert.doesNotMatch(JSON.stringify(v),/cottage|spillway|orchard|market|returned|power-restored/);
  assert.throws(()=>send(s,finish('market')));
});
test('1.2','Investigation succeeds or leads to an independent proof route',()=>{
  const success=run(fresh(0),check,'confirm');
  const pending=send(fresh(5),check);
  assert.match(pending.pending.label,/Investigation.*DC 13/);
  assert.deepEqual(send(pending,'cancel').rolls,[]);
  const failed=send(pending,'confirm');
  assert.deepEqual(failed.known.hero,[]);
  assert.equal(failed.rolls[0].success,false);
  assert.match(view(failed).hint,/old key/);
  assert.equal(view(failed).encounter,'Enter the lockhouse');
  assert.throws(()=>send(failed,check));
  assert.deepEqual(success.known.hero,['bypass']);
  assert.deepEqual(run(failed,take,show).known.hero,success.known.hero);
  assert.doesNotMatch(response(success),/I trust you/);
});
test('1.3','Inert rules and references validated before play',()=>{
  const invalid=[
    n=>n.people[0].reactions[0].ending='survey',
    n=>n.people[0].reactions.push({shown:'survey',line:'Bad event'}),
    n=>n.people.push({...n.people[0],id:'sara'}),
    n=>n.people[0].reactions.push({line:'Missing test'}),
    n=>n.people[0].reactions[0].met=false,
    n=>n.people[0].reactions[0].grant='power-restored',
    n=>n.people[0].reactions=Array(33).fill(n.people[0].reactions[0]),
    n=>n.guidance[0].needs=['unknown'],
    n=>n.guidance[0].holding='ivo',
    n=>n.guidance[0].attempted='show-key',
    n=>n.guidance[0].at='absent',
    n=>n.guidance[0].text='x'.repeat(161),
    n=>n.guidance=Array(33).fill(n.guidance[0]),
    n=>n.events[0].fact='power-restored',
    n=>delete n.encounter.victoryFact
  ];
  for(const mutate of invalid){const x=A.copy(doc);mutate(x);assert.throws(()=>A.pack(x))}
  console.log('Rejected '+invalid.length+' invalid policy, link and privilege mutations');
});
test('1','Packed story preserves the opening, map and failure fallback',()=>{
  const loaded=A.read(A.canonical(area));
  assert.deepEqual(loaded,area);
  for(const s of [fresh(),send(fresh(),talk),run(fresh(5),check,'confirm')]){
    assert.deepEqual(P.view(loaded,A.copy(s)),view(s));
    assert.deepEqual(endings(s),[]);
  }
});
test('2.1','Only actual promises, meetings and item presentations affect Ivo',()=>{
  const s=fresh(),pending=send(s,promise);
  assert.equal(response(send(pending,'cancel')),response(s));
  const promised=send(pending,'confirm');
  assert.match(response(promised),/hold the plank/);
  assert.equal(response(send(promised,'switch')),response(s));
  assert.doesNotMatch(JSON.stringify(view(send(promised,'switch'))),/promise|plank until/);
  assert.doesNotMatch(response(run(promised,ask('I tell Ivo to wait.'),'confirm')),/hold the plank/);
  const proposal=run(s,take,ask('Show old iron key to Ivo'));
  assert.doesNotMatch(response(send(proposal,'cancel')),/I trust/);
  const shown=send(proposal,'confirm');
  assert.equal(response(shown),response(run(s,take,show)));
  assert.match(response(shown),/I trust/);
  const told=run(shown,{verb:'report',fact:'bypass'},'switch');
  assert.equal(response(told),response(s));
  assert.match(response(send(s,talk)),/stairs/);
  assert.match(response(run(s,talk,{verb:'report',fact:'briefed'},'switch')),/Help me get this gate/);
});
test('2.2','Current guidance agrees with the DM, never exposing a hidden option',()=>{
  const s=fresh();
  for(const state of [s,send(s,talk),run(s,talk,'switch'),send(s,take),run(s,take,show)]){
    const hint=view(state).hint;
    assert(hint.length<=160);
    assert.doesNotMatch(hint,/spillway|flood Ivo/);
    const answer=send(state,ask('What should I do next?'));
    assert.equal(answer.history.at(-1).line,hint);
    assert.equal(answer.pending,null);
  }
  assert.equal(view(send(s,check)).hint,undefined);
  assert.equal(view(run(s,talk,'switch')).hint,view(s).hint);
});
const journey=expedition(run(fresh(),talk,promise,'confirm'));
const victory=board=>({verb:'victory',revision:board.revision});
test('2.3','Exact first completed return required even after both victories',()=>{
  const missing=expedition(fresh(),{omitCrank:true});
  for(const slot of [journey.quay,journey.loft,journey.before,missing.returned]){
    assert(!slot.play.cleared);
    assert.deepEqual(endings(slot.play),[]);
    assert.throws(()=>send(slot.play,victory(slot.board),slot.board),/No victory/);
  }
  const b=journey.returned;
  assert.equal(b.board.completedAt,b.board.revision);
  assert.deepEqual(b.play.encounter,{revision:b.board.revision,entry:2});
  assert.equal(b.play.history.filter(h=>h.action.verb==='victory').length,1);
  assert.deepEqual(b.play,journey.later.play);
  assert.throws(()=>send(fresh(),victory(journey.later.board),journey.later.board),/Duplicate result/);
  const forged=A.copy(missing.returned.board);
  forged.completedAt=forged.revision;
  assert.throws(()=>send(fresh(),victory(forged),forged));
});
test('2','A rejoined companion cannot claim the absent visitor’s experience',()=>{
  const before=A.copy(journey.before);
  const after=journey.returned;
  const replay=send(before.play,victory(after.board),after.board);
  assert.deepEqual(view(replay),view(after.play));
  assert.match(response(replay),/kept your word/);
  assert.doesNotMatch(response(send(replay,'switch')),/kept your word/);
  const alone=expedition(fresh(),{solo:true}).later;
  V.inspect(alone,true);
  const unbriefed=send(alone.play,'switch');
  assert.deepEqual(endings(unbriefed),[]);
  assert.doesNotMatch(response(unbriefed),/brought the crank/);
  assert.match(view(unbriefed).hint,/Switch to Elara/);
  const informed=run(alone.play,{verb:'report',fact:'power-restored'},'switch');
  assert.doesNotMatch(response(informed),/brought the crank/);
});
test('3.1','Competing endings preview, cancel and commit exactly once',()=>{
  const returned=journey.returned.play;
  assert.deepEqual(endings(returned),['market','orchard']);
  assert.throws(()=>send(returned,finish('spillway')));
  const clue=run(returned,take,show);
  assert.deepEqual(endings(clue),['market','orchard','spillway']);
  const outcomes=new Set(),responses=new Set();
  for(const id of endings(clue)){
    const draft=send(clue,finish(id));
    assert.equal(send(draft,'cancel').ending,null);
    const result=send(draft,'confirm');
    assert.equal(result.ending,id);
    assert.deepEqual(endings(result),[]);
    assert.equal(view(result).hint,undefined);
    assert.throws(()=>send(result,finish('market')));
    outcomes.add(view(result).outcome);
    responses.add(response(result));
  }
  assert.equal(outcomes.size,3);
  assert.equal(responses.size,3);
});
function reopen(slot){
  const db=disk(),store=V.open(db);
  store.commit(V.add(store.data,A.copy(slot)));
  return V.open(db).current;
}
test('3.2','Restored pending decision and retry preserve all costs and witnesses',()=>{
  const slot=journey.returned;
  const withCheck=run(slot.play,check,'confirm');
  const pending={...slot,play:send(withCheck,finish('orchard'))};
  const restored=reopen(pending);
  assert.deepEqual(restored,pending);
  const cmd=P.request(area,restored.play,{verb:'confirm'});
  const accepted=P.step(area,restored.play,cmd);
  assert.deepEqual(accepted,send(pending.play,'confirm'));
  assert.equal(P.step(area,accepted,cmd),accepted);
  assert.equal(accepted.rolls.length,1);
  assert.equal(accepted.memory.length,1);
  assert.equal(accepted.history.filter(h=>h.action.verb==='victory').length,1);
  const changed=A.copy(restored);
  changed.play.history[0].shown='show-key';
  assert.throws(()=>V.inspect(changed,true));
  const damaged=A.copy(restored);
  damaged.board.completedAt--;
  assert.throws(()=>V.inspect(damaged,true));
});
test('3.3','Legacy ferry retains its public shape and ordinary dialogue',()=>{
  const s=P.create(ferry,{play:'public',seed:9});
  assert(!Object.hasOwn(P.view(ferry,s),'hint'));
  const after=P.step(ferry,s,P.request(ferry,s,{verb:'talk',id:'npc.tess'}));
  assert.equal(after.history[0].line,'Tess · “'+ferry.people[0].text+'”');
  assert(!Object.hasOwn(after.history[0],'met'));
});
test('3','Every branch can complete from a cold copy of the returned play',()=>{
  const b=journey.returned,slot={...b,play:run(b.play,take,show)};
  for(const id of ['market','orchard','spillway']){
    const clean=reopen(slot);
    const final=run(clean.play,finish(id),'confirm',talk);
    const again=reopen({...clean,play:final});
    assert.deepEqual(view(again.play),view(final));
    assert.equal(again.play.ending,id);
  }
});
test('root','Public lockhouse, both fights, the crank, Ivo and one final decision',()=>{
  const b=journey.returned;
  assert.deepEqual(b.board.effects.map(e=>[e.floor,e.outcome]),[['quay','victory'],['loft','victory']]);
  assert(b.board.itemOwner);
  assert.equal(b.board.floor,'quay');
  assert.equal(b.board.completedAt,b.board.revision);
  assert.equal(b.play.encounter.revision,b.board.revision);
  const end=run(b.play,talk,finish('market'),'confirm',talk);
  assert.match(view(end).journal.at(-1).line,/stalls are dry/);
  assert.deepEqual(V.fork({...b,play:end}).play.known,end.known);
  console.log('Verified '+b.board.revision+' board commands. Story result recorded once at the quay.');
});
assert.equal(passed,13);
console.log('PASS all 13 story checks');
