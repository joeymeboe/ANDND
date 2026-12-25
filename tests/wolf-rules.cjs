// Exercise the rules against Bell Lane's real board and the spell drawer catalog.
// Die streams assert both the type and number of dice consumed at each decision.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const source = ['renderer', 'navigation', 'spell-data', 'spell-practice', 'wolf-rules']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'game', name+'.js'), 'utf8'))
  .join('\n');
const {WolfRules:R, SpellPractice:P, encounter, plan, pin, undo, Lens} =
  vm.runInNewContext(source+'\n({WolfRules,SpellPractice,encounter,plan,pin,undo,Lens})');

function fight(stored) {
  const b=encounter();
  R.setup(b,stored);
  return {b,d:b.duel,book:b.duel.book};
}

function rolling(sequence, run) {
  let i=0;
  const result=run(sides=>{
    assert(i<sequence.length, 'Unexpected d'+sides);
    const [expected,value]=sequence[i++];
    assert.equal(sides,expected,'Wrong die rolled');
    assert(value>=1 && value<=sides,'Invalid test roll');
    return value;
  });
  assert.equal(i,sequence.length,'Not all expected rolls consumed');
  return result;
}

const cast=(b,id,slot,cell,rolls=[])=>rolling(rolls,r=>R.cast(b,P.get(id),slot,cell,r));
const attack=(b,...values)=>rolling(values.map(v=>[20,v]),r=>R.attackRoll(b,r));
const bite=(b,hit,shield,rolls=[])=>rolling(rolls,r=>R.bite(b,hit,shield,r));

test('starting a new duel resets resources and retains only the saved book history and preferences',()=>{
  const old=P.initial();
  old.sort='often'; old.filters.action=['Reaction'];
  P.cast(old,'shield',1);
  const {b,d,book}=fight(JSON.stringify(old));
  assert.deepEqual([...book.slots],[4,3,2]);
  assert.equal(book.counts.shield,1);
  assert.equal(book.sort,'often');
  assert.deepEqual([...book.filters.action],['Reaction']);
  assert.deepEqual([d.hp,d.foe,b.turn,b.budget],[32,37,1,6]);
  assert(d.action&&d.bonus&&d.reaction&&d.wolfReaction);
  assert.equal(b.cells.filter(c=>c.block).length,1);
  assert(b.wolf.block);
  assert.equal(R.distance(b.current,b.wolf),3);
});

test('movement uses the rendered grid, forbids occupied cells and respects locked waypoints',()=>{
  const {b}=fight(), lens=new Lens();
  lens.board=true; lens.fit(390,844);
  const grid=(q,r)=>{
    const cell=b.cellAt(q,r), screen=lens.xy(cell);
    return b.near(lens.ground(screen.x,screen.y));
  };
  assert(plan(b,b.wolf));
  assert.equal(plan(b,grid(0,0)),'');
  assert(pin(b));
  assert.equal(plan(b,grid(0,2)),'');
  assert(b.route.every(c=>c!==b.wolf));
  assert.equal(b.budget,6);
  assert(!R.maneuver(b,'dash'));
  assert(!cast(b,'magic-missile',1,b.wolf));
  assert.equal(b.duel.book.uses.length,0);
  undo(b);assert.equal(b.route.length,2);
  undo(b);assert.equal(b.route.length,0);
  b.budget=1;
  assert(plan(b,grid(0,0)));
  assert.equal(b.route.length,0);
  assert(R.maneuver(b,'dash'));assert.equal(b.budget,7);
  assert(!R.maneuver(b,'dash'));
  R.recover(b);assert.equal(b.budget,6);
});

test('invalid spells, timing, targets and slot levels cost nothing',()=>{
  const {b,d,book}=fight();
  for(const id of ['shield','counterspell','feather-fall','mage-hand']){
    const s=P.get(id);
    assert(R.ready(b,s,s.level));
    assert(!cast(b,id,s.level,b.current));
  }
  assert(!cast(b,'magic-missile',0,b.wolf));
  assert(!cast(b,'fire-bolt',0,b.current));
  assert(!cast(b,'fireball',2,b.wolf));
  assert(!cast(b,'fireball',3,{...b.wolf}));
  assert(!cast(b,'misty-step',2,b.current));
  assert(!cast(b,'misty-step',2,b.wolf));
  d.enemy=true;assert(!cast(b,'light',0,b.current));d.enemy=false;
  d.phase={};assert(!cast(b,'light',0,b.current));d.phase=null;
  assert.deepEqual([...book.slots],[4,3,2]);
  assert.equal(book.uses.length,0);
  assert(d.action&&d.bonus);
  assert(cast(b,'light',0,b.current));assert(d.light);
  assert(!cast(b,'fire-bolt',0,b.wolf));
});

test('Misty Step can follow or precede an action cantrip without consuming movement',()=>{
  for(const first of [true,false]){
    const {b,d,book}=fight();
    const dest=b.cellAt(1,3);
    b.budget=0;
    const jump=()=>assert(cast(b,'misty-step',2,dest));
    const bolt=()=>assert(cast(b,'fire-bolt',0,b.wolf,[[20,1]]));
    if(first){ jump();bolt(); }else{ bolt();jump(); }
    assert.equal(b.current,dest);
    assert.equal(b.budget,0);
    assert(!d.bonus&&!d.action);
    assert.equal(d.foe,R.wolfMax);
    assert.deepEqual([...book.slots],[4,2,2]);
    assert.equal(book.counts['fire-bolt'],1);
    assert(!cast(b,'misty-step',2,b.cellAt(0,0)));
  }
});

test('leveled actions and bonus spells exclude each other in either order',()=>{
  const {b,book}=fight();
  assert(cast(b,'misty-step',2,b.cellAt(0,0)));
  assert(!cast(b,'magic-missile',1,b.wolf));
  R.recover(b);
  assert(cast(b,'magic-missile',3,b.wolf,[[4,3]]));
  assert.equal(b.duel.foe,R.wolfMax-20);
  assert(!cast(b,'misty-step',2,b.cellAt(0,-1)));
  assert.deepEqual([...book.slots],[4,2,1]);
  assert.deepEqual([...book.uses],['magic-missile','misty-step']);
});

test('spell attacks check AC, critical dice, slow expiry and close-range disadvantage',()=>{
  const {b,d}=fight();
  assert(cast(b,'ray-of-frost',0,b.wolf,[[20,8],[8,2],[8,3]]));
  assert(d.slow);assert.equal(d.foe,R.wolfMax-5);
  R.recover(b);assert(!d.slow);
  b.current=b.cellAt(0,0);
  assert(cast(b,'fire-bolt',0,b.wolf,[[20,20],[20,7]]));
  assert.equal(d.foe,R.wolfMax-5);
  R.recover(b);b.current=b.cellAt(0,-1);
  assert(cast(b,'fire-bolt',0,b.wolf,[[20,20],[10,10],[10,10],[10,10],[10,10]]));
  assert.equal(d.foe,0);
  assert(!cast(b,'misty-step',2,b.cellAt(0,0)));
});

test('the blast includes the fourth ring and rolls separate saves, halving odd totals down',()=>{
  const {b,d}=fight(), center=b.cellAt(0,2);
  assert(R.aimed('fireball')&&R.aimed('misty-step')&&!R.aimed('magic-missile'));
  assert(R.inBlast(center,b.current));
  assert(!R.inBlast(b.cellAt(0,3),b.current));
  const damage=[1,2,2,2,2,2,2,2].map(x=>[6,x]);
  assert(cast(b,'fireball',3,center,[...damage,[20,11],[20,12]]));
  assert.deepEqual([d.foe,d.hp],[R.wolfMax-15,R.heroMax-7]);
  R.recover(b);
  assert(cast(b,'fireball',3,b.cellAt(0,3),[...damage,[20,12]]));
  assert.deepEqual([d.foe,d.hp],[R.wolfMax-22,R.heroMax-7]);
  R.recover(b);
  assert(!cast(b,'fireball',3,center));
  assert.equal(d.book.counts.fireball,2);
});

test('only leaving reach provokes, unless already protected or the wolf spent its reaction',()=>{
  const {b,d}=fight();
  const route=[b.cellAt(0,-1),b.cellAt(0,0),b.cellAt(1,0),b.cellAt(2,0)];
  assert.equal(R.provoke(b,route.slice(0,3)),-1);
  assert.equal(R.provoke(b,route),3);
  d.wolfReaction=false;assert.equal(R.provoke(b,route),-1);
  d.wolfReaction=true;
  assert(R.maneuver(b,'disengage'));assert.equal(R.provoke(b,route),-1);
  R.recover(b);assert.equal(R.provoke(b,route),3);
  assert(cast(b,'invisibility',2,b.current));
  assert.equal(R.provoke(b,route),-1);
  R.recover(b);
  assert(cast(b,'fire-bolt',0,b.wolf,[[20,2],[20,8],[10,2],[10,4]]));
  assert.equal(d.focus,'');
  assert.equal(d.foe,R.wolfMax-6);
});

test('a Shield reaction against an opportunity bite costs one slot and prevents Misty Step',()=>{
  const {b,d,book}=fight();
  assert.equal(R.shieldSlot(b,attack(b,1)),0);
  book.slots[0]=0;
  const hit=attack(b,11);
  assert.equal(R.shieldSlot(b,hit),2);
  assert.equal(bite(b,hit,true),0);
  assert(d.guard&&!d.reaction);
  assert.equal(d.hp,R.heroMax);
  assert.deepEqual([...book.slots],[0,2,2]);
  assert.equal(book.counts.shield,1);
  assert(!cast(b,'misty-step',2,b.cellAt(0,0)));
  d.enemy=true;
  assert(!attack(b,11).hit);
  assert.equal(R.shieldSlot(b,attack(b,12)),0);
  R.recover(b);
  assert(d.reaction&&!d.guard&&d.action&&d.bonus);
  assert(cast(b,'misty-step',2,b.cellAt(0,0)));
  assert.equal(R.shieldSlot(b,attack(b,7)),0);
  d.enemy=true;
  assert.equal(R.shieldSlot(b,attack(b,7)),2);
});

test('critical bites, prone, dodge and standing use the correct dice and movement',()=>{
  const {b,d}=fight();
  const hit=attack(b,20);
  assert(hit.crit&&hit.hit);
  assert.equal(bite(b,hit,false,[[6,1],[6,2],[6,3],[6,4],[20,13]]),13);
  assert.equal(d.hp,19);assert(d.prone);
  assert(attack(b,2,7).hit);
  assert(R.maneuver(b,'dodge'));
  assert(!attack(b,6).hit); // prone and dodge cancel
  b.budget=2;assert(!R.maneuver(b,'stand'));
  b.budget=3;assert(R.maneuver(b,'stand'));
  assert.equal(b.budget,0);assert(!d.prone);
  assert(!attack(b,20,1).hit);
  R.recover(b);
  assert(!d.dodge);assert.equal(b.turn,2);
});

test('concentration gives extra movement and a failed check removes only that bonus',()=>{
  const {b,d}=fight();
  b.budget=4;
  assert(cast(b,'fly',3,b.current));assert.equal(b.budget,10);
  R.recover(b);assert.equal(b.budget,12);
  assert(R.maneuver(b,'dash'));assert.equal(b.budget,24);
  assert.equal(bite(b,attack(b,8),false,[[6,1],[6,2],[20,8],[20,14]]),6);
  assert.equal(d.focus,'fly');assert(!d.prone);
  b.budget-=3;
  assert.equal(bite(b,attack(b,8),false,[[6,1],[6,2],[20,7],[20,14]]),6);
  assert.equal(d.focus,'');
  assert.equal(b.budget,9);
  assert.equal(R.speedFor(d),6);
});

test('Fly and Invisibility last at most 100 and 600 rounds and never stack',()=>{
  for (const [id,duration] of [['fly',100],['invisibility',600]]) {
    const {b,d}=fight();
    assert(cast(b,id,P.get(id).level,b.current));
    for (let i=1;i<duration;i++) R.recover(b);
    assert.equal(d.focus,id);
    R.recover(b);
    assert.equal(d.focus,'');
    assert.equal(b.budget,6);
  }
  const {b,d}=fight();
  assert(cast(b,'fly',3,b.current));
  R.recover(b);
  assert(cast(b,'invisibility',2,b.current));
  assert.equal(d.focus,'invisibility');
  assert.equal(b.budget,6);
});

test('an exhausted book still supports cantrips but cannot spend a Shield reaction',()=>{
  const {b,d,book}=fight();
  book.slots.fill(0);
  const hit=attack(b,7);
  assert.equal(R.shieldSlot(b,hit),0);
  assert.equal(bite(b,hit,true,[[6,3],[6,4],[20,14]]),10);
  assert(d.reaction&&!d.guard);
  assert(!cast(b,'magic-missile',1,b.wolf));
  assert(cast(b,'fire-bolt',0,b.wolf,[[20,10],[10,4],[10,3]]));
  assert.deepEqual([...book.uses],['fire-bolt']);
});
