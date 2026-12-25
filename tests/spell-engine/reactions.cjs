'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {pilot,scene:basic,library}=require('./pilot.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const focus=require('../../campaign/spell-focus.cjs');
const counter=require('../../campaign/spell-levels/3/counterspell.cjs');
const fly=require('../../campaign/spell-levels/3/fly.cjs');
const handlers=[counter,fly];
const noDraw=()=>assert.fail('extra draw');
function scene(s){
  const base=basic(s);
  for(const entity of base.entities)entity.willing=s.units[entity.id].willing;
  return base;
}
const engine=create(library,scene,handlers);
function example(actor='hero',rank=6){
  const {state:s,choice,other}=pilot(actor);
  s.units[other].position={q:1,r:0};
  s.counterOffers={hero:['ally'],ally:['hero']};
  for(const id of [actor,other]){
    const book=['counterspell','fly'];
    s.casters[id]={...derive(library,{actor:id,cls:'wizard',level:13,mods:{int:4},learned:book,prepared:book}),
      components:{freeHands:1,canSpeak:true,armorProficient:true,focusTypes:[],items:[{id:'pouch',type:'components',quantity:1}]}};
  }
  const q={...choice,id:'fly',rank,targets:[actor]};
  const begin={kind:'confirm',choice:q,quote:engine.quote(s,q),replace:null};
  return {s,other,begin};
}
function replay(s){
  // The caller owns the decision routing. No external session is reachable.
  const session={execute(state,cmd,draw){
    if(cmd.kind==='confirm')return engine.commit(state,cmd.choice,cmd.quote,cmd.replace,draw);
    return engine.respond(state,cmd,draw);
  }};
  const reader=segment(library,scene,s,handlers,session);
  let history=reader.begin();
  return (cmd,draw=noDraw)=>{
    const before=structuredClone(history);
    const next=reader.append(history,cmd,draw);
    assert.deepEqual(before,history);
    history=JSON.parse(JSON.stringify(next));
    const state=reader.restore(history);
    assert.deepEqual(state,next.state);
    assert.throws(()=>reader.append(history,cmd,noDraw));
    return state;
  };
}
function option(s,rank){
  const offers=engine.offers(s);
  const selected=offers.find(x=>rank?x.approval?.rank===rank:x.kind==='pass');
  assert(selected);
  return selected;
}
for(const seat of ['hero','ally']){
  test(seat+' · 6 / 4 / 3, every paid boundary restored, only surviving reactions roll',()=>{
    for(const pass of [false,true]){
      const {s,other,begin}=example(seat),next=replay(s);
      const first=next(begin);
      assert.equal(first.casters[seat].pools['slot-6'].remaining,0);
      assert.deepEqual(first.effects,[]);
      assert.throws(()=>engine.quote(first,{...begin.choice,revision:first.revision}));
      const second=next(option(first,4));
      assert.equal(second.casters[other].pools['slot-4'].remaining,2);
      assert.equal(second.turn.reactions[other],false);
      const tape=pass?[10]:[9,12];
      const done=next(option(second,3),sides=>{assert.equal(sides,20);return tape.shift()});
      assert.equal(tape.length,0);
      assert(!done.interrupt);
      assert.equal(done.turn.active,seat);
      assert.equal(done.turn.actions,0);
      assert.deepEqual(done.turn.reactions,{hero:false,ally:false});
      assert.equal(done.casters[other].pools['slot-4'].remaining,2);
      assert.equal(done.casters[seat].pools['slot-3'].remaining,2);
      assert.equal(done.casters[seat].pools['slot-6'].remaining,0);
      assert.equal(done.last.reactions.outcomes.length,2);
      assert.equal(done.last.rolls.length,pass?1:2);
      assert.equal(fly.airborne(done,seat),pass);
      assert.equal(!!done.last.countered,!pass);
      if(pass){
        const raised=structuredClone(done);raised.units[seat].position.z=4;
        const down=focus.resolve(raised,{reason:'release',revision:raised.revision,actor:seat,instance:raised.effects[0].instance},noDraw);
        const floor=(_,from)=>({...from,z:0});
        assert.deepEqual(fly.falls(raised,down,floor).map(e=>e.feet),[20]);
        assert.deepEqual(fly.falls(down,{...down,revision:down.revision+1},floor),[]);
      }
    }
  });
  test(seat+' · automatic counter, expired or declined reaction and invalidated offers',()=>{
    for(const action of ['counter','pass','expire']){
      const {s,other,begin}=example(seat,3),next=replay(s);
      const first=next(begin);
      const reply=option(first,3),copy=structuredClone(first);
      const hidden=structuredClone(first);hidden.units[seat].hidden=true;
      assert.throws(()=>engine.respond(hidden,reply,noDraw));
      assert.throws(()=>engine.respond(first,{...reply,actor:seat},noDraw));
      assert.throws(()=>engine.respond(first,{...reply,event:9},noDraw));
      assert.deepEqual(first,copy);
      let end;
      if(action==='counter'){
        const second=next(reply);
        end=next(option(second));
      }else end=next({...option(first),kind:action});
      assert.equal(end.turn.active,seat);
      assert.equal(end.casters[seat].pools['slot-3'].remaining,2);
      assert.equal(end.casters[other].pools['slot-3'].remaining,action==='counter'?2:3);
      assert.equal(fly.airborne(end,seat),action!=='counter');
      assert.deepEqual(end.last.rolls,[]);
    }
  });
  test(seat+' · only a visible, perceived cast with usable hands and a reaction may interrupt',()=>{
    for(const change of [(s,k)=>s.counterOffers[k]=[],(s,k)=>s.casters[k].components.freeHands=0,
      (s,k)=>s.turn.reactions[k]=false,(s,k)=>s.units[k].position.q=13]){
      const {s,other,begin}=example(seat);
      change(s,other);
      const done=engine.commit(s,begin.choice,begin.quote,null,noDraw);
      assert(!done.interrupt);
      assert(fly.airborne(done,seat));
      assert.equal(done.casters[other].pools['slot-3'].remaining,3);
    }
  });
}
test('interrupted Bless crosses the strict journal and keeps its original payment on expiry',()=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
  const {open}=require('../../campaign/session-journal40.cjs');
  const {s}=example('hero');
  const p=pilot();
  s.casters.hero=p.state.casters.hero;
  const choice=p.choice,approve=engine.quote(s,choice);
  const pending=engine.commit(s,choice,approve,null,noDraw);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spell-reaction-'));
  const play='e'.repeat(32);
  let store;
  try{
    store=open(dir);
    store.create(play,pending);store.close();store=open(dir);
    const restored=store.read(play).snapshot;
    assert.deepEqual(restored,pending);
    const expired=engine.respond(restored,{...option(restored),kind:'expire'},noDraw);
    assert.equal(expired.casters.hero.pools['slot-1'].remaining,1);
    assert.equal(expired.casters.ally.pools['slot-3'].remaining,3);
    assert.deepEqual(expired.effects.map(e=>e.target),['hero','ally']);
    const stopped=engine.respond(restored,option(restored,3),noDraw);
    assert.equal(stopped.last.countered,true);
    assert.equal(stopped.effects.length,0);
    assert.equal(stopped.casters.hero.pools['slot-1'].remaining,1);
    assert.equal(stopped.casters.ally.pools['slot-3'].remaining,2);
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
});
