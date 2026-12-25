'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,follow,commit,p,turn,none}=require('../3/wall-of-sand.cjs');
const {scene}=require('../../spell-world/authority.cjs');
const h=require('../../../campaign/spell-levels/2/flaming-sphere.cjs');
test('Flaming Sphere · obstacle, ignition, final ram and independent turn end',()=>{
  const actor='ally',f=fixture(h,actor,4,{center:p(2,0),ground:true},16,1),{s,other}=f;
  assert.equal(s.casters[actor].cls,'wizard');
  s.units[other].position=p(7,0);s.units.watcher.position=p(14,0);
  s.units.straw={kind:'object',position:p(3,0),place:'room',occupies:false,
    flammable:true,wornBy:null,carriedBy:null,burning:false};
  const {next}=commit(f);
  const path=[{kind:'barrier',height:5,to:p(3,0),surveyed:true,clearance:true},
    {kind:'pit',width:10,to:p(6,0),surveyed:true,clearance:true},{kind:'roll',to:p(7,0)}];
  const move=(steps,draw)=>h.move(next,follow(next,actor,{kind:'move',path:steps,ram:other,
    ground:true,contactFree:true}),scene(next,actor),draw);
  assert.throws(()=>move([...path,{kind:'roll',to:p(8,0)}],none),/Unavailable spell ruling/);
  const {world,ignited}=move(path,d=>d===6?3:1);
  assert.deepEqual(ignited,['straw']);assert.equal(world.units[other].hp,88);
  assert(!world.turn.bonus&&!world.turn.bonusCast);
  assert.equal(h.light(world,scene(world,actor),p(11,0)),'bright');
  assert.equal(h.light(world,scene(world,actor),p(15,0)),'dim');
  const end=(n,draw)=>h.end(n,follow(n,other,{kind:'end'}),scene(n,other),draw);
  const out=end(turn(world,other),d=>d===6?3:20).world;
  assert.equal(out.units[other].hp,82);assert.deepEqual(out.casters,next.casters);
  assert.throws(()=>end(out,none),/Unavailable spell ruling/);
});
