'use strict';
// Trusted turn and perception inputs. This router is only for the local journal.
const assert=require('node:assert/strict'),{test}=require('node:test');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {pilot,library}=require('./pilot.cjs');
const {open}=require('../../campaign/session-journal40.cjs');
const {bind}=require('../../campaign/spell-journal.cjs');
const focus=require('../../campaign/spell-focus.cjs');
const timing=require('../../game/spell-timing.js');
const play='4'.repeat(32),never=()=>assert.fail('unexpected roll');
const hash=createHash('sha256').update(library.edition);
for(const name of [__filename,'../../campaign/spell-decision.cjs','../../campaign/spell-focus.cjs',
  '../../campaign/spell-support.cjs','../../game/spell-timing.js'])hash.update(fs.readFileSync(require.resolve(name)));
const rules=hash.digest('hex');
function example(actor){
  const {state:s,engine,choice,other}=pilot(actor);
  s.effects=[{instance:1,spell:'guidance',caster:actor,target:other,concentration:true,start:0,until:60}];
  s.units[other].position.q=1;
  s.units[other].hp=3;
  s.readyOffers={[actor]:['called']};
  const q={...choice,id:'cure-wounds',targets:[other],ready:'called'};
  const plan=engine.plan(s,q),quote=engine.quote(s,q);
  assert.deepEqual(plan.approval,quote);
  assert.equal(plan.debit.when,'confirmation');
  assert.equal(quote.replace,1);
  const command={kind:'confirm',choice:q,quote,replace:1};
  const session={execute(state,c,draw){
    if(c.kind==='confirm')return engine.commit(state,c.choice,c.quote,c.replace,draw);
    if(c.kind==='next')return {...state,turn:timing.next(state.turn,c.actor),revision:state.revision+1};
    return engine.readyEvent(state,c,draw);
  }};
  return {s,engine,q,command,other,session};
}
for(const actor of ['hero','ally']){
  test(actor+' · Ready pays once, missed and declined triggers, reaction and replay',()=>{
    const {s,engine,q,command,other,session}=example(actor);
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spell-ready-'));
    let db,writer,now;
    function reopen(){
      db?.close();db=open(dir);
      writer=bind({store:db,play,library,initial:s,rules,session});
    }
    function submit(cmd,draw=never){
      const n=now.revision,op=String(n+1).padStart(32,'0');
      now=writer.submit(n,op,cmd,draw);
      reopen();
      assert.deepEqual(writer.resume(),now);
      assert.deepEqual(writer.submit(n,op,cmd,never),now);
      assert.equal(now.state.casters[actor].pools['slot-1'].remaining,1);
      return now.state;
    }
    const event=(kind,number)=>({actor,kind,number,triggerId:q.ready,revision:now.state.revision});
    try{
      reopen();now=writer.start();
      assert.throws(()=>writer.submit(0,'1'.repeat(32),{...command,replace:null},never));
      assert.deepEqual(writer.resume(),now);
      const held=submit(command);
      assert.equal(held.turn.actions,0);
      assert.equal(held.effects.length,0);
      assert.equal(held.units[other].hp,3);
      assert.equal(focus.current(held,actor).held,true);
      const waiting=submit({kind:'next',actor:other});
      assert.throws(()=>engine.readyEvent(waiting,{...event('signal',1),triggerId:'unknown'},never));
      submit(event('signal',1));
      const passed=submit(event('pass',1));
      assert(passed.turn.reactions[actor]);
      assert.throws(()=>engine.readyEvent(passed,event('signal',1),never));
      const offered=submit(event('signal',2));
      const moved=structuredClone(offered);moved.units[other].position.q=2;
      const release=event('release',2);
      assert.throws(()=>engine.readyEvent(moved,release,never),/target/i);
      const done=submit(release,(n,i)=>{assert.deepEqual([n,i],[8,0]);return 6});
      assert.equal(done.units[other].hp,12);
      assert.equal(done.turn.active,other);
      assert.equal(done.turn.reactions[actor],false);
      assert.equal(focus.current(done,actor),null);
      assert.throws(()=>engine.readyEvent(done,{...release,revision:done.revision},never));
      const {snapshot}=db.read(play);
      assert.deepEqual(snapshot.record.events.map(e=>e.rolls),[[],[],[],[],[],[{sides:8,value:6}]]);
    }finally{db?.close();fs.rmSync(dir,{recursive:true,force:true})}
  });
  test(actor+' · an expired hold or lost concentration gives no refund and no healing',()=>{
    const {s,engine,q,other,session,command}=example(actor);
    for(const bad of [{ready:'invented'},{id:'healing-word'},{targets:[actor,other]}])
      assert.throws(()=>engine.quote(s,{...q,...bad}));
    const held=session.execute(s,command,never);
    const lost=focus.resolve(held,{revision:held.revision,actor,instance:2,reason:'damage',damage:5},()=>1);
    const expired=session.execute(session.execute(held,{kind:'next',actor:other}),{kind:'next',actor});
    for(const after of [lost,expired]){
      assert.equal(focus.current(after,actor),null);
      assert.equal(after.units[other].hp,3);
      assert.equal(after.casters[actor].pools['slot-1'].remaining,1);
      assert.throws(()=>engine.readyEvent(after,{revision:after.revision,kind:'signal',actor,number:1,triggerId:q.ready},never));
    }
  });
}
