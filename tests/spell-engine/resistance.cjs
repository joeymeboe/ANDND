'use strict';
// One host-owned damage event after a real Resistance and the start of a
// paid long cast. No UI request can set damage, source, die or modifier.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {open}=require('../../campaign/session-journal40.cjs');
const {bind}=require('../../campaign/spell-journal.cjs');
const {pilot,library,scene}=require('./pilot.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {next}=require('../../game/spell-timing.js');
const F=require('../../campaign/spell-focus.cjs');
const A=require('../../campaign/spell-engine/attacks.cjs');
const no=()=>assert.fail('unexpected draw');
const play='f'.repeat(32),rules='a'.repeat(64);
function setup(actor){
  const {state:s,other,engine,choice}=pilot(actor==='hero'?'ally':'hero');
  assert.equal(other,actor);
  s.context='field';s.units[actor].position.q=1;
  s.casters[actor]=derive(library,{actor,cls:'cleric',level:13,mods:{wis:4},
    learned:library.entries.filter(r=>r.level&&r.classes.includes('cleric')).map(r=>r.id),
    prepared:['regenerate'],cantrips:['resistance']});
  s.casters[actor].components=structuredClone(s.casters[choice.actor].components);
  Object.assign(s.casters[actor].components.items[0],{owner:actor,id:"focus"});
  s.units[actor].conSave=1;
  const q={...choice,id:'resistance',rank:0,mode:'cantrip',targets:[actor]};
  const buff=engine.commit(s,q,engine.quote(s,q),null,no);
  buff.turn=next(buff.turn,actor);
  const cast={...choice,id:'regenerate',rank:7,revision:buff.revision,actor,targets:[actor]};
  const initial=engine.commit(buff,cast,engine.quote(buff,cast),null,no);
  return {initial,engine,source:choice.actor};
}
for(const actor of ['hero','ally'])for(const spend of [true,false]){
  test(actor+' · pending save, '+(spend?'spend':'decline')+' through a cold journal retry',()=>{
    const {initial,engine,source}=setup(actor);
    const hit={actor,revision:initial.revision,kind:'injury',reviewed:true,part:{type:'force',sum:6}};
    const session={execute(s,c,draw){
      if(c.kind==='injury'){assert.deepEqual(c,hit);return A.injury(s,hit,draw)}
      return F.respond(s,c,draw);
    }};
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spell-resistance-'));
    let store;
    function reopen(){
      store?.close();store=open(dir);
      return bind({store,play,rules,initial,sceneFor:scene,library,session});
    }
    try{
      const first=reopen();first.start();
      const held=first.submit(0,'1'.repeat(32),hit,no);
      const s=held.state;
      assert.equal(s.units[actor].hp,9);assert.equal(s.lastDamage.focus.pending,true);
      const actions=F.options(s);
      assert.deepEqual(actions.map(a=>a.spendResistance),[true,false]);
      const choice=actions.find(a=>a.spendResistance===spend);
      assert.throws(()=>engine.progress(s,s.revision,1,false,no));
      assert.throws(()=>F.respond(s,{...choice,actor:source},no));
      assert.throws(()=>F.respond(s,{...choice,damage:1},no));
      assert.throws(()=>F.respond({...s,clock:1},choice,no));
      const again=reopen();assert.deepEqual(again.resume(),held);
      assert.deepEqual(again.submit(0,'1'.repeat(32),hit,no),held);
      const draws=[];
      const answer=again.submit(1,'2'.repeat(32),choice,d=>{draws.push(d);return d===20?5:4});
      const out=answer.state;
      assert.deepEqual(draws,spend?[20,4]:[20]);assert.equal(out.lastFocus.total,spend?10:6);
      assert.deepEqual(out.lastDamage.focus,out.lastFocus);assert.deepEqual(F.options(out),[]);
      assert.equal(!!out.pending,spend);assert.equal(!!F.current(out,source),!spend);
      assert.equal(out.casters[actor].pools['slot-7'].remaining,1);
      assert.throws(()=>F.respond(out,choice,no));
      assert.deepEqual(reopen().submit(1,'2'.repeat(32),choice,no),answer);
      if(spend){
        const done=engine.progress(out,out.revision,60,false,()=>1);
        assert.equal(done.casters[actor].pools['slot-7'].remaining,0);
      }
    }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
  });
}
