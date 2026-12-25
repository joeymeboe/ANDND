'use strict';
// Independent receipt for Chat 1's joined reader. Check at every boundary,
// including cancellation, replay and the impact of interrupting a ritual.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture,sequence,digest,play}=require('../spell-joined.cjs');
const {open}=require('../../campaign/session-journal40.cjs');
const history=[[20,20],[4,3],[10,7],[10,8]];
const steps=['review','cancel','review','cast','boundary','review','cast','boundary',
  'review','cast','boundary','review','cancel','review','cast','boundary','review','cast','elapsed','elapsed'];
function run(actor,interrupt,restart){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spell-engine-pair-'));
  const other=actor==='hero'?'ally':'hero';
  let h,db;
  try{
    h=fixture(dir,actor);
    const traces=sequence(h,restart,interrupt);
    assert.deepEqual(h.rolls,history);
    assert.equal(traces.length,steps.length);
    let game=1;
    for(const [i,t] of traces.entries()){
      const j=i+1;
      assert.equal(t.step,steps[i]);
      if(!['review','cancel'].includes(t.step))game++;
      assert.equal(t.revision,j);assert.equal(t.game,game);
      assert.equal(t.actor,(j>=5&&j<=7)||j>=16?other:actor);
      assert.deepEqual(t.slots,[j>=4?1:2,2]);
      assert.equal(t.dice,j>=7?4:0);
      assert.equal(t.clock,j<8?0:j<11?6:j<16?12:j<19?18:j===19||interrupt?318:624);
      const focus=j<4||j>18?null:j<10?'bless':j<15?'guidance':'resistance';
      assert.deepEqual(t.focus,[focus,j<18||j===20&&interrupt?null:'detect-magic']);
    }
    const final=structuredClone(h.state());
    assert.equal(traces.at(-1).state,digest(final));
    assert.equal(final.units.guardian.hp,0);
    assert.deepEqual(final.effects,interrupt?[]:[{spell:'detect-magic',rank:1,caster:other,target:other,start:624,
      until:1224,concentration:true,instance:12}]);
    h.resume();
    assert.deepEqual(h.state(),final);
    assert.deepEqual(h.rolls,history);
    h.close();h=null;
    db=open(dir);
    const {revision,snapshot}=db.read(play);
    assert.equal(revision,20);
    assert.equal(new Set(snapshot.operations).size,20);
    const {events,state}=snapshot.record;
    assert.deepEqual(state,final);
    assert.deepEqual(events.map(e=>e.rolls.length),steps.map((_,i)=>i===6?4:0));
    assert.deepEqual(events[6].rolls.map(d=>[d.sides,d.value]),history);
    return {traces,final};
  }finally{h?.close();db?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
for(const actor of ['hero','ally'])for(const stop of [false,true])
  test(actor+' · '+(stop?'interrupted':'completed')+' ritual, same dice, actions and balances on every restart',()=>{
    assert.deepEqual(run(actor,stop,true),run(actor,stop,false));
  });
