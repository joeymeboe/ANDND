const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../game/trials.js'), R=require('../game/encounter.js'), W=require('../game/world.js');

function fixture() {
  const data=new Map([['briarwick.demo.1','prior street'],['briarwick.hud.v1','prior layout']]);
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  return {storage,data};
}

test('reject changed, missing and repeated writes without losing the last playable turn',()=>{
  const {storage,data}=fixture();
  const fresh=T.save(storage,null,T.create());
  const opened=T.save(storage,fresh,T.start(fresh.state,{seed:1}));
  assert.throws(()=>T.save(storage,fresh,opened.state),/Save changed/);
  const next=T.step(opened.state,T.select(opened.state,'Guard'));
  assert.throws(()=>T.save({...storage,setItem(){throw Error('out of space');}},opened,next),/space/);
  assert.deepEqual(T.load(storage).state,opened.state);
  const torn={...storage,setItem(k,v){storage.setItem(k,v.slice(0,30));}};
  assert.throws(()=>T.save(torn,opened,next),/verified/);
  const recovered=T.load(storage);
  assert(recovered.recovered);
  assert.deepEqual(recovered.state,opened.state);
  const committed=T.save(storage,recovered,next);
  assert.deepEqual(committed.state,next);
  assert.throws(()=>T.save(storage,recovered,next),/Save changed/);
  assert.equal(data.get('briarwick.demo.1'),'prior street');
  assert.equal(data.get('briarwick.hud.v1'),'prior layout');
  storage.setItem(T.key+'.0','bad');storage.setItem(T.key+'.1','also bad');
  assert.throws(()=>T.load(storage),/preserved/);
  assert.equal(storage.getItem(T.key+'.1'),'also bad');
});

test('typed, button and scripted choices resolve identically without handing the script a save',async()=>{
  let state=T.start(T.create(),{seed:1});
  const ref=R.choices(state.battle).find(c=>c.type==='spark');
  const cmd=await T.propose(()=>state,async data=>{
    assert.deepEqual(Object.keys(data),['revision','options']);
    assert(!JSON.stringify(data).includes('rng'));
    const index=data.options.findIndex(x=>x.label.startsWith('Spark'));
    data.options[index].label='changed';
    return {index,revision:data.revision};
  });
  assert.deepEqual(cmd,ref);
  for(const text of ['spark','I cast Spark!','Spark · Wisp 1','spark foe1']){
    assert.deepEqual(T.step(state,T.select(state,text)), T.step(state,ref));
  }
  assert.throws(()=>T.select(state,'spark and then guard'));
  const pair=T.start(T.create(),{seed:1,foes:2});
  const near=T.step(pair,T.select(pair,'move 0 -1'));
  assert.throws(()=>T.select(near,'Spark'),/specific target/);
  assert.equal(T.select(near,'Spark · Wisp 2').target,'foe2');
  assert.equal(T.select(state,'move 0 -1').type,'move');
  assert.equal(T.select(state,'end turn').type,'end');
  await assert.rejects(T.propose(()=>state,()=>new Promise(()=>{}),5),/time/);
  await assert.rejects(T.propose(()=>state,()=>({index:999,revision:state.revision})),/invalid/);
  const old=state;
  await assert.rejects(T.propose(()=>state,({revision})=>{
    state=T.step(old,ref);return {index:0,revision};
  }),/Expired/);
  assert.strictEqual(T.step(state,ref),state);
  assert.equal(state.battle.rolls.length,3);
  assert.throws(()=>T.select(state,'spark'));
});

test('one encounter result per trial, including interruption at the outcome',()=>{
  const seen=new Set();
  for(let seed=1;seed<=45 && seen.size<4;seed++){
    const {storage}=fixture();
    let frame=T.save(storage,null,T.create());
    frame=T.save(storage,frame,T.start(frame.state,{seed}));
    let count=0;
    while(frame.state.battle){
      assert(++count<200);
      const state=frame.state,battle=state.battle;
      const prefer=['withdraw','negotiate','end','spark'][seed%4];
      const command=(battle.active==='pc'&&R.choices(battle).find(c=>c.type===prefer))||R.ai(battle);
      const next=T.step(state,command);
      assert.deepEqual(T.step(T.restore(JSON.parse(JSON.stringify(state))),command),next);
      if(!next.battle){
        seen.add(next.result.outcome);
        assert.equal(state.world.encounters.length,0);
        assert.equal(next.world.encounters.length,1);
        const outcome=next.world.history.at(-1);
        assert.strictEqual(W.apply(next.world,outcome),next.world);
        assert.throws(()=>T.save({...storage,setItem(){throw Error('interruption');}},frame,next),/interruption/);
        assert.deepEqual(T.load(storage).state,state);
      }
      T.save(storage,frame,next);
      frame=T.load(storage);
      assert.deepEqual(frame.state,next);
    }
  }
  assert.deepEqual([...seen].sort(),['defeat','negotiated','victory','withdrawal']);
});

test('cross an interrupted rest and reload before each of three consecutive paired trials',()=>{
  let state=T.create({role:'mystic'});
  const act=kind=>{
    const cmd=W.actions(state.world).find(o=>o.command.kind===kind &&
      (kind!=='rest'||o.command.minutes===60)).command;
    state=T.restore(T.explore(state,cmd));
  };
  act('promise');act('cast');
  for(let i=0;i<3;i++){
    state=T.start(state,{heroes:2,foes:2,seed:i+42});
    for(let n=0;state.battle;n++){
      assert(n<250);
      state=T.restore(T.step(state,R.ai(state.battle)));
    }
    act('rest');
    if(!i){assert.equal(state.world.minute,30);act('rest');}
    assert.equal(state.world.pc.hp,state.world.pc.maxHp);
    assert.equal(state.world.pc.slots,state.world.pc.maxSlots);
    assert.equal(state.world.encounters.length,i+1);
  }
});
