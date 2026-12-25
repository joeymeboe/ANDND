'use strict';
const h=require('../../../campaign/spell-levels/4/confusion.cjs');
const {run,assert,point,high,low,next,refuse,follow,Conditions}=require('../../dm-spell-agents.cjs');
run(h,({s,a,other},rank)=>{
  a.origin=point(10);
  const t=s.units.guardian;
  t.hidden=true;
  if(rank===6){
    s.units[other].position=point(9);
    s.units.observer={...s.units[other],position:point(11)};
    t.melee={reviewed:true,reach:5,attack:4,ability:'str',count:1,sides:6,flat:2,type:'piercing',magical:false};
  }
  if(rank===7){
    s.units[other].position=point(5);
    return (n,i)=>i===0?19:1;
  }
},({other},s,rank)=>{
  assert(Conditions.traits(s,'guardian').noReaction);
  const turn=next(s,'guardian');
  if(rank===4){
    assert.equal(s.effects.length,1);assert(!Conditions.traits(s,other).noReaction);
    const moved=follow(h.start,turn,'start-turn',{},n=>n===10?1:3);
    assert.equal(moved.units.guardian.position.q,16);
    assert(!moved.units.guardian.remaining&&!moved.turn.actions&&!moved.turn.bonus);
    refuse(()=>follow(h.start,moved,'start-turn'));
    const out=follow(h.end,moved,'end-turn',{attempt:false});
    assert(out.effects.length);refuse(()=>follow(h.end,out,'end-turn',{attempt:true}));return out;
  }
  if(rank===5){
    assert.equal(s.effects.length,2);
    const idle=follow(h.start,turn,'start-turn',{},()=>6);
    assert.equal(idle.units.guardian.remaining,0);assert(!idle.turn.actions);
    const done=follow(h.end,idle,'end-turn',{attempt:true},high);
    assert.equal(done.effects.length,1);assert.equal(done.effects[0].target,other);
    assert(!Conditions.traits(done,'guardian').noReaction);return done;
  }
  if(rank===6){
    const forced=follow(h.start,turn,'start-turn',{},n=>({10:8,2:2,20:12,6:4})[n]);
    assert.equal(forced.units.observer.hp,114);assert.equal(forced.units[other].hp,120);
    assert(!forced.turn.actions);
    return forced;
  }
  assert.equal(s.last.events.length,2);assert.equal(s.effects.length,1);
  refuse(()=>follow(h.end,turn,'end-turn',{attempt:true}));
  const ordinary=follow(h.start,turn,'start-turn',{},()=>10);
  assert(ordinary.turn.actions&&ordinary.units.guardian.remaining===30&&Conditions.traits(ordinary,'guardian').noReaction);
  const failed=follow(h.end,ordinary,'end-turn',{attempt:true},low);
  assert.equal(failed.effects.length,1);return failed;
});
