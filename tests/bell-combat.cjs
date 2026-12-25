// Interrupt the actual quest controller in a fresh VM at every player decision.
// Only rendering and storage are stubbed. Commands, rules and timers run normally.
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=['renderer','navigation','spell-data','spell-practice','combat','wolf-rules','wolf-duel']
  .map(file=>fs.readFileSync(path.join(__dirname,'..','game',file+'.js'),'utf8')).join('\n;\n');
const program=new vm.Script(source+'\n;({WolfDuel,SpellPractice,Combat,encounter,WolfRules})');
const json=raw=>JSON.parse(JSON.stringify(raw));

function create({saved,seed=450,hp=32,foe=37}={}){
  const saves=[],finished=[];
  const game={steps:[]},hero={},Bell={};
  const host={game,hero,Bell,paused:'',updatePlan(){},toast(){},el(){return{}},
    closePanel(){host.paused=''},localStorage:{setItem(){throw Error('Practice write')}}};
  const {WolfDuel:W,SpellPractice:P,Combat,encounter,WolfRules:R}=program.runInNewContext(host);
  Bell.state={seed,hp,foe,book:P.initial()};
  Bell.saveBattle=board=>{
    const candidate=W.snapshot(board);
    W.validate(candidate);
    saves.push(json(candidate));return true;
  };
  Bell.finish=board=>{finished.push(json(W.snapshot(board)))};
  const b=encounter();b.quest=true;
  W.setup(b);if(saved)W.restore(b,saved);
  game.battle=b;
  game.wolf={x:b.wolf.x,y:b.wolf.y,phase:0,stride:0};
  Object.assign(hero,{x:b.current.x,y:b.current.y,phase:0,stride:0});
  const d=b.duel;
  const state=()=>json(W.snapshot(b));
  function animate(){
    for(let i=0;i<400&&d.phase&&!['reaction'].includes(d.phase.kind)&&!finished.length;i++)Combat.tick(b,.088);
    assert(!d.phase||d.phase.kind==='reaction'||finished.length===1);
  }
  const act=id=>W.handle(id,b);
  function aim(id,slot,cell){
    const s=P.get(id);
    assert(!R.ready(b,s,slot));
    d.aim={s,slot,cell:cell??(R.hostile(id)?b.wolf:R.aimed(id)?null:b.current)};
    Bell.saveBattle(b);
  }
  function target(q,r){W.board(b,b.cellAt(q,r))}
  return {b,d,game,Bell,host,W,R,P,hero,saves,finished,state,animate,act,aim,target};
}
function verifyRestart(run){
  const saved=run.saves.at(-1);
  assert(saved);
  const restarted=create({saved});
  // Kill playback now. The persisted decision must already be final.
  const count=run.saves.length;
  run.animate();
  assert.equal(count,run.saves.length);
  assert.deepEqual(run.state(),saved);
  assert.deepEqual(restarted.state(),saved);
  return restarted;
}

test('restore the board, placement, movement and spell preview with no draw or charge',()=>{
  const run=create({hp:18,foe:21});
  run.target(1,-2);run.act('pin');run.target(1,-1);
  let resumed=verifyRestart(run);
  assert.equal(resumed.b.route[0],resumed.b.cellAt(1,-2));
  assert.equal(resumed.b.pins[0],resumed.b.route[0]);
  resumed.act('undo');assert.equal(resumed.b.route.length,1);
  resumed.act('move');assert.equal(resumed.d.phase.kind,'walk');
  resumed=verifyRestart(resumed);assert.equal(resumed.b.budget,5);
  assert.equal(resumed.b.current,resumed.b.cellAt(1,-2));
  assert.equal(resumed.b.cells.filter(c=>c.block).length,1);
  assert(resumed.b.wolf.block);assert.equal(resumed.d.hp,18);assert.equal(resumed.d.foe,21);
  resumed.aim('fireball',3);resumed=verifyRestart(resumed);
  assert.equal(resumed.d.aim.cell,null);
  resumed.target(0,3);resumed=verifyRestart(resumed);
  assert.equal(resumed.d.aim.cell,resumed.b.cellAt(0,3));
  resumed.act('castCancel');resumed=verifyRestart(resumed);
  assert.equal(resumed.d.aim,null);assert.equal(resumed.d.rolls.length,0);
  assert.deepEqual([...resumed.d.book.slots],[4,3,2]);
  resumed.aim('magic-missile',1);resumed=verifyRestart(resumed);
  assert.equal(resumed.d.aim.cell,resumed.b.wolf);
  resumed.act('castConfirm');resumed.act('castConfirm');
  resumed=verifyRestart(resumed);assert(!resumed.d.action);
  assert.deepEqual([...resumed.d.book.slots],[3,3,2]);
  assert.equal(resumed.d.book.counts['magic-missile'],1);
  assert.deepEqual(resumed.state().duel.rolls,[{command:1,kind:'cast',sides:4,value:2}]);
});

for(const opportunity of [false,true]){
  for(const use of [true,false]){
    test((opportunity?'opportunity':'wolf')+' attack and '+(use?'accept':'decline')+' Shield survive restart',()=>{
      const run=create();
      if(opportunity){
        run.target(0,0);run.act('move');run.animate();
        run.target(0,-2);run.act('move');
      }else run.act('turn');
      const resumed=verifyRestart(run);
      assert.equal(resumed.d.phase.kind,'reaction');
      assert.equal(resumed.d.pending.attack.total,14);
      assert.equal(resumed.d.rolls.length,1);
      assert(!resumed.W.back());
      const before=resumed.state();
      resumed.act('turn');resumed.act('move');
      assert.deepEqual(resumed.state(),before);
      for(const r of [run,resumed]){
        r.act(use?'useShield':'skipShield');
        r.act(use?'useShield':'skipShield');
      }
      const result=verifyRestart(resumed);run.animate();
      assert.deepEqual(run.state(),result.state());
      assert.equal(result.d.pending,null);assert.equal(result.d.phase,null);
      assert.equal(result.d.hp,use?32:22);
      assert.equal(result.d.rolls.length,use?1:4);
      assert.equal(result.d.book.slots[0],use?3:4);
      assert.equal(result.d.prone,!use);
      assert.equal(result.b.route.length,0);
      if(opportunity){
        assert.equal(result.b.turn,1);assert.equal(result.d.guard,use);
        assert.equal(result.b.current.r,use?-2:0);assert.equal(result.b.budget,use?2:4);
        assert.equal(result.d.wolfReaction,false);
      }else{
        assert.equal(result.b.turn,2);assert.equal(result.d.guard,false);
        assert.equal(result.b.budget,6);assert.equal(result.d.reaction,true);
      }
    });
  }
}

test('retain remaining actions, conditions, concentration expiry and deterministic dice',()=>{
  let r=create({seed:1850});
  r.aim('fly',3);r.act('castConfirm');r=verifyRestart(r);
  assert.equal(r.d.focus,'fly');assert.equal(r.d.expires,101);
  assert.equal(r.b.budget,12);assert(!r.d.action);
  r.act('turn');r=verifyRestart(r);
  assert.equal(r.b.turn,2);assert.equal(r.d.rolls[0].value,20);
  assert.equal(r.d.rolls.filter(row=>row.sides===6).length,4);
  assert(r.d.log.some(line=>line.includes('CON ')));
  if(r.d.prone){r.host.paused='choices';r.act('stand');r=verifyRestart(r)}
  r.host.paused='choices';r.act('dash');r=verifyRestart(r);
  assert(r.d.dashed&&!r.d.action);
  const copy=create({saved:r.state()});
  for(const a of [r,copy]){a.act('turn');a.animate()}
  assert.deepEqual(copy.state(),r.state());
});

test('terminal cast and bite each persist before presentation, including simultaneous falls',()=>{
  for(const mode of ['victory','defeat','both']){
    const r=create({hp:1,foe:1,seed:1850});
    if(mode==='defeat')r.act('turn');
    else{
      if(mode==='both')r.aim('fireball',3,r.b.wolf);
      else r.aim('magic-missile',1);
      r.act('castConfirm');
    }
    const saved=r.saves.at(-1);
    assert.equal(saved.duel.hp===0,mode!=='victory');assert.equal(saved.duel.foe===0,mode!=='defeat');
    const n=r.saves.length;assert(!r.finished.length);r.animate();
    assert.deepEqual(r.finished,[saved]);assert.equal(r.saves.length,n);
  }
});

test('reject invalid board state, forged pending rolls, stale targets and illegal commands',()=>{
  const r=create(),s=r.state();
  for(const mutate of [
    m=>m.current=m.wolf, m=>m.wolf=[100,3],m=>m.budget=7,m=>m.duel.hp=33,
    m=>m.duel.book.slots[1]=-1,m=>m.duel.enemy=true,m=>m.route=[[0,1]],
    m=>m.duel.aim={id:'magic-missile',slot:1,cell:m.current},
    m=>m.duel.aim={id:'shield',slot:1,cell:m.current}
  ]){
    const value=json(s);mutate(value);assert.throws(()=>r.W.validate(value));
  }
  r.act('turn');r.animate();const damaged=r.state();damaged.duel.pending.slot=2;
  assert.throws(()=>r.W.validate(damaged));
  assert.throws(()=>r.W.validate({...s,duel:{...s.duel,log:['<b>']}}));
});
