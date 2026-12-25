'use strict';
const assert=require('node:assert/strict');
const h=require('../../../campaign/spell-levels/5/hold-monster.cjs');
const learn=require('../../../campaign/dm-spell-learning.cjs');
const {pick}=require('../../dm-spell-learning.cjs');
const {cold,seats,confirm}=require('../../dm-spell-upper.cjs');
const {library:lib,pilot,scene}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const timing=require('../../../game/spell-timing.js');
const no=()=>assert.fail('unearned die');
const engine=create(lib,scene,[h]);
let n=0;
for(const actor of seats){
  const host={actor,cls:'bard',level:13};
  const steps=[];
  for(let level=1;level<=13;level++){
    const p=learn.options(lib,host,steps),step=pick(p);
    if(level===9){assert(p.any.includes(h.id));step.learn=[h.id]}
    steps.push(step);
  }
  const {caster}=learn.replay(lib,host,cold(steps),{cha:4});
  for(const rank of [5,6,7])for(const context of ['board','field','room']){
    const {state,other,choice}=pilot(actor);
    const items=[{id:'rod',owner:actor,type:'straight-iron',quantity:1}];
    state.context=context;
    state.casters[actor]={...cold(caster),components:{freeHands:1,focusTypes:[],canSpeak:true,armorProficient:true,items}};
    const ids=[other,'guardian','last'];
    state.turn=timing.start(actor,[actor,...ids]);
    for(const [i,k] of ids.entries())state.units[k]={...cold(state.units.guardian),saves:{wis:1},
      type:['beast','undead','construct'][i],position:{q:12+3*i,r:0}};
    const q={...choice,rank,id:h.id,targets:ids.slice(0,rank-4)};
    const f={state,q,other,engine};
    const low=confirm(f,d=>{assert.equal(d,20);return 1});
    assert.equal(low.last.rolls.length,rank===7?2:1);
    assert.deepEqual(low.effects.map(x=>x.target),q.targets.filter(k=>k!=='guardian'));
    if(rank>=6)assert.deepEqual(low.last.events[1],{id:'guardian',immune:true});
    const pass=confirm(f,()=>20);assert.equal(pass.effects.length,0);
    const empty=confirm({...f,q:{...q,targets:['guardian']}},no);assert(!empty.effects.length);
    assert.equal(empty.last.rolls.length,0);
    low.turn=timing.next(low.turn,other);
    const step={kind:'repeat-save',turn:4,actor:other,revision:low.revision};
    const released=engine.repeat(cold(low),step,()=>20);
    assert.equal(released.effects.length,Number(rank===7));
    assert(!engine.repeatDue(released,other));
    assert.throws(()=>engine.repeat(released,{...step,revision:released.revision},no));
    const failed=engine.repeat(low,step,()=>1);
    assert(engine.repeatDue(failed,other));
    assert.throws(()=>engine.repeat(failed,{...step,revision:failed.revision},no));
    const reject=change=>{
      const s=cold(state);change(s.units[other]);
      assert.throws(()=>engine.quote(s,q));
    };
    reject(u=>u.hidden=true);reject(u=>u.type='unknown');reject(u=>u.position.q=19);
    if(rank===7)reject(u=>u.position.q=11);
    assert.throws(()=>engine.quote(state,{...q,targets:[...q.targets,actor]}));
    const offer=engine.quote(state,q),alter=cold(state);
    alter.units[other].type='undead';
    assert.throws(()=>engine.commit(alter,q,offer,null,no));
    assert(!JSON.stringify(offer).includes('undead'));
    n++;
  }
}
console.log('Hold Monster',n,'real Bard steps, cluster and sight, private exclusion, repeats, mixed targets, stale type');
