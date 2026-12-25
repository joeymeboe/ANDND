'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,follow,commit,p,turn,none,ray,denied}=require('../3/wall-of-sand.cjs');
const {scene}=require('../../spell-world/authority.cjs');
const h=require('../../../campaign/spell-levels/2/dust-devil.cjs');
test('Dust Devil · recovered bonus move through sand, obscurity and reviewed end-turn push',()=>{
  const actor='ally',a={air:true,center:p(1,0)},f=fixture(h,actor,4,a,9,1),{other,s}=f;
  denied(f);a.center=p(4,0);
  s.units[other].position=p(3,0);s.units[other].saves.str=0;
  s.units.watcher.position=p(8,0);
  const {next}=commit(f);
  const move=follow(next,actor,{kind:'move',clearance:true,path:[p(3,0),p(2,0)],
    substrates:['sand','none'],nextCasterTurn:3});
  const moved=h.move(next,move,scene(next,actor));
  assert(!moved.turn.bonus&&!moved.turn.bonusCast);assert.equal(moved.units[other].hp,100);
  assert.deepEqual(h.sight(moved,'room',[p(4,0),p(5,0)],ray),{...ray,visible:false});
  const n=turn(moved,other);
  const finish=(state,draw)=>h.end(state,follow(state,other,{kind:'end',contactFree:true,
    push:[p(4,0),p(5,0)]}),scene(state,other),draw);
  const {world,events}=finish(n,d=>d===8?4:1);
  assert.equal(events[0].delta.damage,12);assert.deepEqual(world.units[other].position,p(5,0));
  assert.equal(world.units[other].remaining,30);assert.deepEqual(world.casters,next.casters);
  assert.throws(()=>finish(world,none),/Unavailable spell ruling/);
  assert(!h.obscured(turn(world,actor),'room',p(2,0)));
});
