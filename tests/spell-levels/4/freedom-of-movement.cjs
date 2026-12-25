'use strict';
const assert=require('node:assert/strict');
const {cold,run}=require('../../../evidence/production/spells/6.5/phone-a2/fixtures.cjs');
const {grid,rail,p}=require('../../spell-world/geometry.cjs');
const map=grid([rail(5)]);
run('freedom-of-movement',{
  focus:false,
  prepare({actor,state}){
    state.casters[actor].components.items=[{id:'strap',type:'leather-strap',owner:actor,quantity:1}];
  },
  verify({actor,state,q,other,after,expired,suppressed,engine,h,temp}){
    const {traits}=temp('campaign/spell-engine/conditions.cjs');
    const {begin,leg,refresh}=temp('campaign/spell-world/stride.cjs');
    const {area}=temp('campaign/spell-world/movement.cjs');
    const {apply}=temp('campaign/spell-engine/saves.cjs');
    const timing=temp('game/spell-timing.js');
    assert.deepEqual(after.casters[actor].components,state.casters[actor].components);
    const absent=cold(state);absent.casters[actor].components.items=[];
    assert.throws(()=>engine.quote(absent,q));
    absent.casters[actor].components.items=[{id:'pouch',type:'components',owner:actor,quantity:1}];
    assert.equal(engine.quote(absent,q).material,null);
    const movement={base:30,slowed:15,difficult:true,underwater:true,attackPenalty:true};
    assert.deepEqual(h.movement(after,other,movement),{speed:30,difficult:false,underwater:false,attackPenalty:false});
    assert.equal(h.movement(after,other,{...movement,underwater:false}).attackPenalty,true);
    assert.equal(h.movement(expired,other,movement).speed,15);
    const frozen=cold(after);
    frozen.units[other].conditions=[{kind:'paralyzed',id:'hex',magical:true}];
    frozen.effects.push({spell:'web',target:other,condition:'restrained',conditionId:'web',start:0,until:90});
    assert(traits(frozen,other).canMove);
    frozen.effects[0].suppressed=true;assert(traits(frozen,other).paralyzed);
    const caught=cold(after);
    caught.units[other].saves={wis:0};
    caught.effects.push({spell:'bless',caster:other,target:other,instance:1,start:0,until:60,concentration:true});
    const [result]=apply(caught,{id:'hold-person',rank:2,actor},{save:{ability:'wis'},dc:14,
      hold:{condition:'paralyzed',seconds:60}},{ids:[other]},()=>1);
    assert(result.immune);assert.equal(caught.effects.length,2);assert(traits(caught,other).canAct);
    function start(s){
      const b=cold(s);b.turn=timing.next(b.turn,other);
      b.areas.mud=area([p(2,0)],{difficult:true});
      const source={caster:actor,spell:'spirit-guardians',instance:7,concentration:true,start:s.clock,until:s.clock+60};
      b.effects.push(source);b.areas.guard={...area([p(1,0),p(2,0)]),source};
      return begin(b,other,30);
    }
    const walk=s=>leg(s,map,s.revision,p(2,0)).world;
    const moved=walk(start(after));
    assert.equal(moved.stride.spent,5);assert.equal(moved.units[other].remaining,25);
    for(const off of [suppressed,expired]){
      const slowed=walk(start(off));
      assert.equal(slowed.stride.spent,10);assert.equal(slowed.units[other].remaining,5);
    }
    const blocked=start(after);blocked.areas.mud.barrier=true;
    assert.throws(()=>walk(blocked));
    const bound=cold(moved);
    bound.units[other].conditions=[{id:'hand',kind:'grappled',magical:false},
      {id:'rope',kind:'restrained',magical:false},{id:'ill',kind:'poisoned',magical:false}];
    const trapped=refresh(bound),event={actor:other,turn:bound.turnNo,revision:bound.revision,condition:'hand'};
    assert.equal(trapped.units[other].remaining,0);
    for(const change of [{actor},{turn:1},{condition:'ill'},{condition:'missing'}]){
      assert.throws(()=>h.escape(trapped,{...event,...change}));
    }
    for(const magical of [true,undefined]){
      const bad=cold(trapped);bad.units[other].conditions[0].magical=magical;
      assert.throws(()=>h.escape(bad,event));
    }
    const spent=cold(trapped);spent.stride.spent=26;assert.throws(()=>h.escape(spent,event));
    spent.stride.spent=25;assert.equal(h.escape(spent,event).stride.spent,30);
    const loose=h.escape(trapped,event);
    assert.throws(()=>h.escape(loose,event));
    assert.equal(loose.stride.spent,10);assert.equal(loose.units[other].remaining,0);
    const free=h.escape(cold(loose),{...event,revision:loose.revision,condition:'rope'});
    assert.equal(free.units[other].remaining,15);assert.equal(free.turn.actions,1);
    assert.deepEqual(free.units[other].conditions.map(c=>c.id),['ill']);
    assert.deepEqual(free.casters,after.casters);
    return {spent:moved.stride.spent,afterEscapes:free.units[other].remaining,held:false};
  }
});
