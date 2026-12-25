'use strict';
const h=require('../../../campaign/spell-levels/5/bigbys-hand.cjs');
const {run,assert,point,low,next,refuse,follow,Links}=require('../../dm-spell-agents.cjs');
const target='guardian';
const command=(s,mode,extra={},draw)=>follow(h.command,s,'command',
  {origin:s.effects[0].origin,command:{mode,path:[],target,...extra}},draw);
run(h,({s,a,q,other},rank)=>{
  a.origin=point(3);q.targets=[target];
  a.command={mode:'fist',target,path:[4,5,6,7,8].map(point)};
  if(rank===5)return n=>n===20?14:3;
  if(rank===6){Object.assign(a.command,{mode:'grapple',defend:'acrobatics'});return ()=>7}
  s.units[other].kind='object';
  return n=>n===20?20:2;
},({actor,other},s,rank)=>{
  const r=s.effects[0];
  assert.equal(r.origin.q,8);assert.equal(r.object.ac,20);
  assert.equal(r.object.hp,s.units[actor].maxHp);assert(!r.object.occupies);
  if(rank===5){
    assert.equal(s.units.guardian.hp,108);
    refuse(()=>command(s,'interpose'));
    const bonus=next(s,actor);
    refuse(()=>command(bonus,'push',{direction:{q:1,d:0},feet:30}));
    const move=command(bonus,'push',{direction:{q:1,d:0},feet:25},()=>8);
    assert(!move.turn.bonus&&move.turn.actions===1);
    assert.equal(move.units.guardian.position.q,15);assert.equal(move.effects[0].origin.q,13);
    assert.equal(move.lastAgent.events[0].hand.die.length,2);
    const cover=command(next(move,actor),'interpose');
    assert.deepEqual(h.guard(cover,actor,r.instance,target,point(14)),{blocked:true,cover:2,difficult:false});
    cover.units.guardian.scores.str=27;
    assert(h.guard(cover,actor,r.instance,target,point(14)).difficult);
    cover.units.guardian.position=point(16);
    const tracked=follow(h.track,cover,'track',{origin:point(13),path:[point(14)]});
    assert.equal(tracked.effects[0].origin.q,14);return tracked;
  }
  if(rank===6){
    assert(h.held(s,target));
    const squeeze=command(next(s,actor),'crush',{},low);
    assert.equal(squeeze.lastAgent.rolls.length,4);assert.equal(squeeze.units.guardian.hp,104);
    const freed=follow(h.escape,next(squeeze,target),'escape',{defend:'acrobatics'},(n,i)=>i?20:1);
    assert(!h.held(freed,target));assert(!freed.turn.actions);
    refuse(()=>command(next(freed,actor),'crush'));
    assert(!h.held(Links.advance(squeeze,60),target));return freed;
  }
  assert.equal(s.last.events[0].part.values.length,16);
  const turn=next(s,actor);
  refuse(()=>command(turn,'fist',{path:[point(9),point(12)]}));
  const object=command(turn,'fist',{target:other},n=>n===20?15:2);
  assert.equal(object.units[other].hp,104);
  const hit={origin:point(8),objectDamage:true,amount:80,serial:1};
  const rough=follow(h.injury,object,'injury',hit);
  assert.equal(rough.effects[0].object.hp,40);
  refuse(()=>follow(h.injury,rough,'injury',hit));
  const lost=follow(h.injury,rough,'injury',{...hit,serial:2});
  assert(!lost.effects.length);return lost;
});
