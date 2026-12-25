'use strict';
// N8R. Bind the real House entry, turn and effect readers to a public yard.
// Replace only the loaders that require private campaign material.
const {test,mock}=require('node:test'),assert=require('node:assert/strict');
const powers=require('../campaign/session-powers43.cjs'),focus=require('../campaign/session-senses43.cjs');
const K=require('../campaign/game-runtime.cjs').Characters.creator2;
const ledger=require('../campaign/session-effects43.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const B=require('../campaign/dm-house-battle43.cjs');
const incidents=require('../campaign/dm-house-incidents43.cjs');
const mark={trigger:[1,0,0],marks:[]};
const room=(()=>{
  mock.method(require('../campaign/dm-house-sources43.cjs'),'wisdom',()=>({test:{save:0}}));
  mock.method(require('../campaign/dm-house-board43.cjs'),'bind',()=>({revision:'unused'}));
  mock.method(require('../campaign/room-geometry43.cjs'),'proximity',()=>({
    edition:'yard',inputs:{},full:'test',records:{test:mark,pit:mark}
  }));
  try{
    return incidents.bind({rules:{edition:'yard',locations:{},fights:{}},profiles:{profiles:{test:{
      label:'Test',hp:10,count:1,dex:-25,multi:0,immune:[],resist:[]
    }}}}, {}, {});
  }finally{mock.restoreAll()}
})();
const spells=powers.create(E,{
  adjacent:()=>true,targets:(_s,_k,id)=>id==='detect-magic'?[{key:'token',label:'Public token'}]:[],
  apply:()=>true
});
const both=['hero','ally'];
function start(seed){
  const d=K.defaults('druid');
  d.picks['class-cantrips']=['guidance','resistance'];d.picks['class-prepared'][0]='detect-magic';
  const hero=K.adjust(d),partyBuild=K.party(hero,{...hero,name:'Nova'});
  const s=E.start({inventory:{entry:'yard'}},{play:'f'.repeat(32),seed,partyBuild});
  for(const [i,k]of both.entries()){
    s.members[k].position=[1,i,0];s.members[k].last='exit';
  }
  return s;
}
function cast(s,k,id,target=k){
  s.actor=k;
  let offer;
  spells.options(s,(op,key,label,verb)=>{
    if(key.id===id&&(id==='detect-magic'?key.method==='slot':key.target===target))offer={op,key,label,verb};
  });
  assert(offer);
  spells.perform(s,offer,[]);
}
function enter(s){
  const rows=[],copy=structuredClone(s),again=[];
  room.trigger(s,'test',rows);room.trigger(copy,'test',again);
  assert.deepEqual(copy,s);assert.deepEqual(again,rows);
  const history=ledger.bind({play:s.play,edition:'a'.repeat(64),rules:'b'.repeat(64)},()=>rows);
  const step={revision:1,head:'c'.repeat(64)};
  const saved=history.append(history.create(),step);
  assert.deepEqual(history.restore(structuredClone(saved),[step]),saved);
  return rows;
}
function act(s,action){
  let cmd;
  room.options(s,(op,key,label,verb)=>{if(key.action===action)cmd={op,key,label,verb}});
  assert(cmd);room.perform(s,cmd,[]);
}
test('a real Guidance cast changes initiative once and never stacks with a later check',()=>{
  const s=start(4);
  cast(s,'hero','guidance');
  const rows=enter(s),bonus=rows.find(row=>row.cause==='guidance.initiative');
  assert.deepEqual(bonus.data,{caster:'hero',bonus:4});
  assert.deepEqual(bonus.audience,['hero']);
  assert.equal(s.actor,'hero'); // 10+4 beats 13 for identical Dexterity.
  assert.equal(s.dice,4);assert(!s.checkAids);
  assert(!E.test(s,'hero','Athletics',10).bonus);
  assert.equal(s.dice,5);
});
test('Resistance affects only the recipient’s first rolled save and independent focus follows damage',()=>{
  for(const k of both)for(const [seed,success]of [[1,false],[10,true]]){
    const other=k==='hero'?'ally':'hero',s=start(seed);
    cast(s,k,'detect-magic');cast(s,other,'resistance',k);
    const initial=structuredClone(s.senses);
    enter(s);assert.deepEqual(s.senses,initial);
    assert(!E.test(s,k,'Perception',10,{passive:true}).bonus);
    assert.equal(s.dice,3);assert(focus.focused(s,other));
    const rows=[],copy=structuredClone(s),again=[];
    B.hurt(s,k,1,'cold',rows);B.hurt(copy,k,1,'cold',again);
    assert.deepEqual([s,rows],[copy,again]);
    assert.equal(rows[0].data.save.success,success);
    assert.equal(rows[0].data.save.bonus.resistance,success?4:3);
    assert.equal(s.dice,5);assert(!s.checkAids);assert(!focus.focused(s,other));
    assert.equal(focus.focused(s,k),success);
    assert(!E.test(s,k,'con',10,{save:true}).bonus);
    if(success){
      const dice=s.dice;
      B.hurt(s,k,s.sheets[k].hp,'cold',rows);
      assert(!focus.focused(s,k));assert.equal(s.dice,dice);
      assert.equal(rows.at(-1).data.save,null);
    }
  }
});
test('a successful self-funded save cannot claim an already consumed effect is still active',()=>{
  const s=start(10),rows=[];
  cast(s,'hero','resistance');enter(s);
  B.hurt(s,'hero',1,'cold',rows);
  assert(rows[0].data.save.success);assert(!focus.focused(s,'hero'));
  assert.equal(rows[0].line,'Resistance used. Your concentration ends.');
});
test('time advances once per room round, expires at the exact deadline and survives withdrawal',()=>{
  const s=start(10);
  cast(s,'hero','detect-magic');cast(s,'ally','resistance');
  E.tick(s,47,[]);
  enter(s);
  for(const k of both)act(s,'end');
  assert.equal(s.clock,65);assert(focus.focused(s,'ally'));
  E.tick(s,1,[]);assert(!s.checkAids);assert(!focus.focused(s,'ally'));
  act(s,'withdraw');
  assert(!s.fight);assert.equal(focus.current(s,'hero').until,600);
  assert.deepEqual(s.sheets.hero.slots,[1,0,0]);
  E.tick(s,534,[]);assert(!focus.focused(s,'hero'));
});
test('an absent caster keeps their clock and can aid the present adventurer once',()=>{
  const s=start(10);
  cast(s,'ally','detect-magic');s.actor='hero';s.members.ally.place='away';
  enter(s);assert.deepEqual(s.fight.party,['hero']);
  act(s,'end');act(s,'withdraw');
  assert.equal(focus.current(s,'ally').until,600);assert.equal(s.clock,12);
  const t=start(1);cast(t,'ally','guidance','hero');
  t.members.ally.place='away';t.actor='hero';
  const rows=enter(t);
  assert.equal(rows.filter(r=>r.cause==='guidance.initiative'&&r.target==='hero').length,1);
  assert(!t.checkAids);assert(!focus.focused(t,'ally'));
});
test('a damaging source absorbed by temporary HP still tests focus exactly once',()=>{
  const s=start(1),rows=[];
  cast(s,'hero','detect-magic');cast(s,'ally','detect-magic');
  enter(s);
  s.buffs=[{spell:'false-life',caster:'hero',target:'hero',hp:4,left:600}];
  const dice=s.dice;
  assert.equal(B.hurt(s,'hero',0,'cold',rows),0);
  assert.equal(s.dice,dice);assert.equal(rows.length,0);
  assert.equal(B.hurt(s,'hero',1,'cold',rows),0);
  assert.equal(s.dice,dice+1);assert.equal(rows.length,1);
  assert(!focus.focused(s,'hero'));assert(focus.focused(s,'ally'));
});
test('two distinct initiative receipts survive replay and an expired spell adds no roll',()=>{
  const s=start(1);
  cast(s,'hero','guidance','ally');cast(s,'ally','guidance','hero');
  const entries=enter(s).filter(r=>r.cause==='guidance.initiative');
  assert.deepEqual(entries.map(r=>[r.target,r.data.caster]),[['hero','ally'],['ally','hero']]);
  assert.equal(s.dice,5);assert(!s.checkAids);
  const t=start(1);cast(t,'hero','guidance');E.tick(t,54,[]);
  assert(!enter(t).some(r=>r.cause==='guidance.initiative'));
  assert.equal(t.dice,3);assert(!t.checkAids);
});
test('a lost recipient releases the giver before the next decision with no clock advance',()=>{
  const s=start(4);cast(s,'ally','resistance','hero');enter(s);
  assert.equal(s.actor,'ally');
  const clock=s.clock;
  // External damage can remove the recipient while the other seat acts.
  B.hurt(s,'hero',100,'cold',[]);
  assert.equal(s.members.hero.status,'lost');
  act(s,'dodge');
  assert.equal(s.clock,clock);assert(!s.checkAids);assert(!focus.focused(s,'ally'));
});
